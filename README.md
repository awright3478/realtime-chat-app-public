SERVER SIDE
Server.js
    Purpose: The heart of my backend - handles everything backend related
    Some functionality includes
        -Connects to MongoDB database
        -Sets up Express server for HTTP requests
        -Sets up Socket.io for real-time WebSocket connections
        -Defines API routes (register, login, get rooms, create rooms)
        -Handles real-time events (join room, send message, typing)
.env
    Purpose: Stores secret/sensitive configuration
    Some info includes:
        -PORT: Which port the server runs on
        -MONGODB_URI: The connection string for our database
        -JWT_SECRET: Secret key for encrypting authentication tokens
package.json
    Purpose: List the libraries required for our server
    It contains:
        -Project name, version, scripts
        -Dependencies: express, socket.io, mongooese, bcryptjs, jsonwebtoken,cors
User.js
    Purpose: Defines what a user looks like in our database
    Contains:
        -username, email and password fields
        -Password hashing (encrypts before saving)
        -Method to compare passwords for when logging in
Room.js
    Purpose: Defines what a room looks like
    Contains:
        -Room name, Who created it, and when
Message.js
    Purpose: Defines what a "message" looks like
    Contains:
        -Message text
        -Who sent it (user ID and username)
        -Which room it's in
        -Timestamp
auth.js
    Purpose: Checks if users are logged in before allowing socket connections
    Some functionality includes:
        -Grabs the JWT token from socket connection
        -Verifies that the toke is valid
        -Extracts user info (userID, username)
        -Allows or blocks the connection
CLIENT SIDE
App.jsx
    Purpose: The entire frontend and UI logic
    Some functionality includes:
        -Manages all the app's states (messages, rooms, user info)
        -handles login/register forms
        -Connects to backend via Socket.io
        -Displays rooms, messages and typing indicators
        -Sends/receives real-time messages
App.css
    Purpose: Makes everything look cleaner
    Some functionality includes:
        -Colors, fonts, layouts, spacing
        -Auth screen styling
        -Chat interface styling
        -Message bubbles, buttons and forms
main.jsx
    Purpose: Boots up React app serving as main entry point
    Some functionality includes:
        -Imports React
        -Mounts the App component to the HTML page
index.html
    Purpose: This is the actual web page that loads in the browser
    Some functionality includes:
        -Contains the <div id="root"> where React renders
        -Loads our javaScript
package.json
    Purpose: Lists frontend dependencies
    Contains:
        -React, Vite, Socket.io-client
        -Build scripts
vite.config.js
    Purpose: Configures Vite so that it runs our dev server
    Some functionality includes:
        -Set up React plugin
        -Configures how to build for production

HOW FILES COMMUNICATE
USER BROWSER
    |
    ⌄
App.jsx (React UI)
    |
    ⌄
Socket.io Client <--> Socket.io Server (server.js)
    |                         |
    ⌄                         ⌄
HTTP Requests <--> Express API (server.js)
                              |
                              ⌄
                            Models (User, Room, Messages)
                                    |
                                    ⌄
                                MongoDB Database