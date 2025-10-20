const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const User = require('./models/User');
const Room = require('./models/Room');
const Message = require('./models/Message');
const authMiddleware = require('./middleware/auth');

const app = express();
const httpServer = createServer(app);

// Middleware
app.use(cors());
app.use(express.json());

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('✅ MongoDB connected');
    console.log('Database:', mongoose.connection.name);
  })
  .catch(err => {
    console.error('❌ MongoDB connection error:', err.message);
  });

// Socket.io setup
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"]
  }
});

// Store active users per room
const activeUsers = new Map(); // roomId -> Set of userIds

// REST API Routes

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Create user
    const user = new User({ username, email, password });
    await user.save();

    // Create token
    const token = jwt.sign(
      { userId: user._id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Create token
    const token = jwt.sign(
      { userId: user._id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all rooms
app.get('/api/rooms', async (req, res) => {
  try {
    const rooms = await Room.find().populate('createdBy', 'username');
    res.json(rooms);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create room
app.post('/api/rooms', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { name } = req.body;

    const room = new Room({
      name,
      createdBy: decoded.userId
    });

    await room.save();
    await room.populate('createdBy', 'username');

    res.status(201).json(room);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get room messages
app.get('/api/rooms/:roomId/messages', async (req, res) => {
  try {
    const messages = await Message.find({ room: req.params.roomId })
      .populate('user', 'username')
      .sort({ timestamp: 1 })
      .limit(100);

    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Socket.io with authentication
io.use(authMiddleware);

io.on('connection', (socket) => {
  console.log('User connected:', socket.username);

  // Join room
  socket.on('join_room', async (roomId) => {
    socket.join(roomId);
    socket.currentRoom = roomId;

    // Add user to active users
    if (!activeUsers.has(roomId)) {
      activeUsers.set(roomId, new Set());
    }
    activeUsers.get(roomId).add(socket.userId);

    // Get room messages
    const messages = await Message.find({ room: roomId })
      .populate('user', 'username')
      .sort({ timestamp: 1 })
      .limit(50);

    socket.emit('room_messages', messages);

    // Broadcast join
    io.to(roomId).emit('user_joined', {
      username: socket.username,
      timestamp: new Date()
    });

    // Send online users
    const onlineUsers = Array.from(activeUsers.get(roomId)).length;
    io.to(roomId).emit('online_count', onlineUsers);
  });

  // Leave room
  socket.on('leave_room', (roomId) => {
    socket.leave(roomId);

    if (activeUsers.has(roomId)) {
      activeUsers.get(roomId).delete(socket.userId);
      const onlineUsers = Array.from(activeUsers.get(roomId)).length;
      io.to(roomId).emit('online_count', onlineUsers);
    }

    io.to(roomId).emit('user_left', {
      username: socket.username,
      timestamp: new Date()
    });
  });

  // Send message
  socket.on('send_message', async (data) => {
    try {
      const message = new Message({
        text: data.text,
        user: socket.userId,
        username: socket.username,
        room: socket.currentRoom
      });

      await message.save();

      io.to(socket.currentRoom).emit('receive_message', {
        id: message._id,
        text: message.text,
        username: message.username,
        userId: message.user,
        timestamp: message.timestamp
      });
    } catch (error) {
      console.error('Error saving message:', error);
    }
  });

  // Typing indicator
  socket.on('user_typing', () => {
    socket.to(socket.currentRoom).emit('user_typing', socket.username);
  });

  socket.on('user_stop_typing', () => {
    socket.to(socket.currentRoom).emit('user_stop_typing');
  });

  // Disconnect
  socket.on('disconnect', () => {
    if (socket.currentRoom && activeUsers.has(socket.currentRoom)) {
      activeUsers.get(socket.currentRoom).delete(socket.userId);
      const onlineUsers = Array.from(activeUsers.get(socket.currentRoom)).length;
      io.to(socket.currentRoom).emit('online_count', onlineUsers);

      io.to(socket.currentRoom).emit('user_left', {
        username: socket.username,
        timestamp: new Date()
      });
    }
    console.log('User disconnected:', socket.username);
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});