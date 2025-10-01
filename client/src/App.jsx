import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client';
import './App.css'

const socket = io('http://localhost:3001');

function App() {
  const [username, setUsername] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [typingUser, setTypingUser] = useState('');
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
      socket.on('receive_message', (message) => {
          setMessages((prev) => [...prev, message]);
      });
      // Listen for user joined
      socket.on('user_joined', (data) => {
          setMessages((prev) => [
              ...prev,
              { type: 'system', text: `${data.username} joined the chat`, timestamp: data.timestamp }
            ]);
          });

      // Listen for user left
      socket.on('user_left', (data) => {
          setMessages((prev) => [
              ...prev,
              { type: 'system', text: `${data.username} left the chat`, timestamp: data.timestamp }
            ]);
          });

      // Listen for online users
      socket.on('online_users', (users) => {
          setOnlineUsers(users);
      });

      // Listen for typing indicator
      socket.on('user_typing', (username) => {
          setIsTyping(true);
          setTypingUser(username);
      });

      socket.on('user_stop_typing', () => {
          setIsTyping(false);
          setTypingUser('');
      });

      return () => {
          socket.off('receive_message');
          socket.off('user_joined');
          socket.off('user_left');
          socket.off('online_users');
          socket.off('user_typing');
          socket.off('user_stop_typing');
          };
      }, []);
  useEffect(() => {
      // Auto-scroll to bottom when new messages arrive
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleJoin = (e) => {
      e.preventDefault();
      if (username.trim()) {
        socket.emit('user_join', username);
        setIsJoined(true);
      }
    };

    const handleSendMessage = (e) => {
      e.preventDefault();
      if (messageInput.trim()) {
        socket.emit('send_message', { text: messageInput });
        setMessageInput('');
        socket.emit('user_stop_typing');
      }
    };

    const handleTyping = (e) => {
      setMessageInput(e.target.value);

      socket.emit('user_typing');

      // Clear existing timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      // Set new timeout
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('user_stop_typing');
      }, 1000);
    };

    const formatTime = (timestamp) => {
      return new Date(timestamp).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
      });
    };

    if (!isJoined) {
      return (
        <div className="join-container">
          <div className="join-box">
            <h1>💬 Realtime Chat</h1>
            <form onSubmit={handleJoin}>
              <input
                type="text"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="username-input"
                autoFocus
              />
              <button type="submit" className="join-button">
                Join Chat
              </button>
            </form>
          </div>
        </div>
      );
    }
  return (
    <div className="chat-container">
      <div className="sidebar">
        <h3>Online Users ({onlineUsers.length})</h3>
        <ul className="user-list">
          {onlineUsers.map((user, index) => (
            <li key={index}>
              <span className="online-dot"></span>
              {user}
            </li>
          ))}
        </ul>
      </div>

      <div className="chat-main">
        <div className="chat-header">
          <h2>General Chat</h2>
          <span className="current-user">Logged in as: {username}</span>
        </div>

        <div className="messages-container">
          {messages.map((msg, index) => (
            <div
              key={msg.id || index}
              className={`message ${msg.type === 'system' ? 'system-message' : ''} ${
                msg.username === username ? 'own-message' : ''
              }`}
            >
              {msg.type === 'system' ? (
                <p className="system-text">{msg.text}</p>
              ) : (
                <>
                  <div className="message-header">
                    <span className="message-username">{msg.username}</span>
                    <span className="message-time">{formatTime(msg.timestamp)}</span>
                  </div>
                  <p className="message-text">{msg.text}</p>
                </>
              )}
            </div>
          ))}
          {isTyping && (
            <div className="typing-indicator">
              {typingUser} is typing...
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleSendMessage} className="message-form">
          <input
            type="text"
            placeholder="Type a message..."
            value={messageInput}
            onChange={handleTyping}
            className="message-input"
          />
          <button type="submit" className="send-button">
            Send
          </button>
        </form>
      </div>
    </div>
  );
}

export default App;

