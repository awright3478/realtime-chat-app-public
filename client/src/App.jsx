import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client';
import './App.css'

const API_URL = 'http://localhost:3001';
let socket = null;

function App() {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isLogin, setIsLogin] = useState(true);
    const [authForm, setAuthForm] = useState({ username: '', email: '', password: '' });
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(localStorage.getItem('token'));

    const [rooms, setRooms] = useState([]);
    const [currentRoom, setCurrentRoom] = useState(null);
    const [newRoomName, setNewRoomName] = useState('');
    const [showCreateRoom, setShowCreateRoom] = useState(false);

    const [messages, setMessages] = useState([]);
    const [messageInput, setMessageInput] = useState('');
    const [onlineCount, setOnlineCount] = useState(0);
    const [isTyping, setIsTyping] = useState(false);
    const [typingUser, setTypingUser] = useState('');

    const messagesEndRef = useRef(null);
    const typingTimeoutRef = useRef(null);

    useEffect(() => {
        if (token) {
          verifyToken();
        }
      }, []);

    const verifyToken = async () => {
        try {
          const response = await fetch(`${API_URL}/api/rooms`, {
            headers: { Authorization: `Bearer ${token}` }
          });

          if (response.ok) {
            setIsAuthenticated(true);
            fetchRooms();
            connectSocket();
          } else {
            localStorage.removeItem('token');
            setToken(null);
          }
        } catch (error) {
          console.error('Token verification failed:', error);
          localStorage.removeItem('token');
          setToken(null);
        }
      };
    const connectSocket = () => {
        const currentToken = localStorage.getItem('token');
        console.log(' Connecting socket with token: ', currentToken ? 'Present' : 'Missing');

        if (!currentToken) {
            console.error('No Token Found!');
            return
            }

        socket = io(API_URL, {
          auth: { token: currentToken }
        });

        socket.on('connect', () => {
          console.log('Socket connected');
        });

        socket.on('room_messages', (msgs) => {
          setMessages(msgs);
        });

        socket.on('receive_message', (message) => {
          setMessages((prev) => [...prev, message]);
        });

        socket.on('user_joined', (data) => {
          setMessages((prev) => [
            ...prev,
            { type: 'system', text: `${data.username} joined`, timestamp: data.timestamp }
          ]);
        });

        socket.on('user_left', (data) => {
          setMessages((prev) => [
            ...prev,
            { type: 'system', text: `${data.username} left`, timestamp: data.timestamp }
          ]);
        });

        socket.on('online_count', (count) => {
          setOnlineCount(count);
        });

        socket.on('user_typing', (username) => {
          setIsTyping(true);
          setTypingUser(username);
        });

        socket.on('user_stop_typing', () => {
          setIsTyping(false);
          setTypingUser('');
        });

        socket.on('connect_error', (error) => {
          console.error('Socket connection error:', error.message);
          console.error('Token being used:', currentToken ? 'exists' : 'missing');
        });
      };

    const fetchRooms = async () => {
        try {
          const response = await fetch(`${API_URL}/api/rooms`);
          const data = await response.json();
          setRooms(data);
        } catch (error) {
          console.error('Error fetching rooms:', error);
        }
    };

    const handleAuth = async (e) => {
        e.preventDefault();

        const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
        const body = isLogin
          ? { email: authForm.email, password: authForm.password }
          : authForm;

        try {
          const response = await fetch(`${API_URL}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });

          const data = await response.json();

          if (response.ok) {
              console.log(' Auth successful, token received');
              localStorage.setItem('token', data.token);
              setToken(data.token);
              setUser(data.user);
              setIsAuthenticated(true);
              await fetchRooms();

              setTimeout(() => {
                  connectSocket();
                  }, 100);
          } else {
              alert(data.error || 'Authentication failed');
          }
        } catch (error) {
            console.error('Auth error:', error);
            alert('Authentication failed');
        }
      };

    const handleLogout = () => {
        if (socket) socket.disconnect();
        localStorage.removeItem('token');
        setToken(null);
        setIsAuthenticated(false);
        setUser(null);
        setCurrentRoom(null);
        setMessages([]);
      };

    const handleCreateRoom = async (e) => {
        e.preventDefault();

        if (!newRoomName.trim()) return;

        try {
          const response = await fetch(`${API_URL}/api/rooms`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ name: newRoomName })
          });

          if (response.ok) {
            const room = await response.json();
            setRooms([...rooms, room]);
            setNewRoomName('');
            setShowCreateRoom(false);
            handleJoinRoom(room);
          } else {
            const data = await response.json();
            alert(data.error || 'Failed to create room');
          }
        } catch (error) {
          console.error('Error creating room:', error);
          alert('Failed to create room');
        }
    };
    const handleJoinRoom = (room) => {
        if (currentRoom) {
          socket.emit('leave_room', currentRoom._id);
        }

        setCurrentRoom(room);
        setMessages([]);
        socket.emit('join_room', room._id);
    };
    const handleSendMessage = (e) => {
        e.preventDefault();

        if (!messageInput.trim() || !currentRoom) {
            console.log('Cannot send - no message or no room');
            return;
            }
        console.log('📤 Sending message:', messageInput, 'to room:', currentRoom._id);
        console.log('Socket connected?', socket?.connected);

        socket.emit('send_message', { text: messageInput });
        setMessageInput('');
        socket.emit('user_stop_typing');
    };
    const handleTyping = (e) => {
        setMessageInput(e.target.value);

        if (!currentRoom) return;

        socket.emit('user_typing');

        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
        }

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
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    if (!isAuthenticated) {
        return (
            <div className="auth-container">
                <div className="auth-box">
                    <h1>💬 Realtime Chat</h1>
                    <div className="auth-tabs">
                <button
                  className={isLogin ? 'active' : ''}
                  onClick={() => setIsLogin(true)}
                >
                  Log-in
                </button>
                <button
                  className={!isLogin ? 'active' : ''}
                  onClick={() => setIsLogin(false)}
                >
                  Register
                </button>
              </div>

              <form onSubmit={handleAuth}>
                {!isLogin && (
                  <input
                    type="text"
                    placeholder="Username"
                    value={authForm.username}
                    onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                    required
                  />
                )}
                <input
                  type="email"
                  placeholder="Email"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  required
                />
                <input
                  type="password"
                  placeholder="Password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  required
                />
                <button type="submit" className="auth-button">
                  {isLogin ? 'Login' : 'Register'}
                </button>
              </form>
            </div>
          </div>
        );
      }

      // Main Chat Interface
      return (
        <div className="chat-container">
          {/* Rooms Sidebar */}
          <div className="sidebar">
            <div className="sidebar-header">
              <h3>Chat Rooms</h3>
              <button onClick={() => setShowCreateRoom(!showCreateRoom)} className="create-room-btn">
                +
              </button>
            </div>

            {showCreateRoom && (
              <form onSubmit={handleCreateRoom} className="create-room-form">
                <input
                  type="text"
                  placeholder="Room name..."
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  autoFocus
                />
                <button type="submit">Create</button>
              </form>
            )}

            <div className="rooms-list">
              {rooms.map((room) => (
                <div
                  key={room._id}
                  className={`room-item ${currentRoom?._id === room._id ? 'active' : ''}`}
                  onClick={() => handleJoinRoom(room)}
                >
                  <span className="room-icon">#</span>
                  <span className="room-name">{room.name}</span>
                </div>
              ))}
            </div>

            <div className="sidebar-footer">
              <div className="user-info">
                <span>👤 {user?.username}</span>
              </div>
              <button onClick={handleLogout} className="logout-btn">
                Logout
              </button>
            </div>
          </div>

          {/* Chat Area */}
          <div className="chat-main">
            {currentRoom ? (
              <>
                <div className="chat-header">
                  <h2># {currentRoom.name}</h2>
                  <span className="online-badge">{onlineCount} online</span>
                </div>

                <div className="messages-container">
                  {messages.map((msg, index) => (
                    <div
                      key={msg._id || msg.id || index}
                      className={`message ${msg.type === 'system' ? 'system-message' : ''} ${
                        msg.username === user?.username ? 'own-message' : ''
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
                    placeholder={`Message #${currentRoom.name}`}
                    value={messageInput}
                    onChange={handleTyping}
                    className="message-input"
                  />
                  <button type="submit" className="send-button">
                    Send
                  </button>
                </form>
              </>
            ) : (
              <div className="no-room-selected">
                <h2>👈 Select a room to start chatting</h2>
                <p>or create a new one!</p>
              </div>
            )}
          </div>
        </div>
      );
    }

export default App;



