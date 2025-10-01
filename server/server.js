// Web framework for handling HTTP routes and middleware
const express = require('express');
// Creates and HTTP server
const { createServer } = require('http');
// enables real-time biderenctional communication between client and server
const { Server } = require('socket.io');
// middleware to handle cross-orgin resource sharing
const cors = require('cors');
// loads environment variables from a .env file
require('dotenv').config();

const app = express();
const httpServer = createServer(app);

app.use(cors());
// creates server to run on
const io = new Server(httpServer, {
    cors: {
        origin: "http://localhost:5173", // Vite's default port
        methods: ["GET", "POST"]
    }
});

const users = new Map();

// handles connection via socket
io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // users joined, log info
    socket.on('user_join', (username) => {
        users.set(socket.id, username);
        console.log(username + ' joined');

        io.emit('user_joined', {
            username,
            userId: socket.id,
            timestamp: new Date()
        });

        const onlineUsers = Array.from(users.values());
        io.emit('online_users', onlineUsers)
    });
    // send message command
    socket.on('send_message', (data) => {
        const username = users.get(socket.id) || 'Anonymous';
        const message = {
        id: Date.now(),
        username,
        userId: socket.id,
        text: data.text,
        timestamp: new Date()
        };
        io.emit('receive_message', message)
    });
    socket.on('user_typing', () => {
        const username = users.get(socket.id);
        socket.broadcast.emit('user_typing', username);
    });
    socket.on('user_stop_typing', () => {
        socket.broadcast.emit('user_stop_typing');
    });

    socket.on('disconnect', () => {
        const username = users.get(socket.id);
        users.delete(socket.id);
        if (username) {
            io.emit('user_left', {
                username,
                timestamp: new Date()
            });
            const onlineUsers = Array.from(users.values());
            io.emit('online_users', onlineUsers);
        }
        console.log('User disconnected:', socket.id);
    });
});
const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
    console.log('Server running on port ' + PORT);
});