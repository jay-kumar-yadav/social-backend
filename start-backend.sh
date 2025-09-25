#!/bin/bash

echo "Starting AI Social Media Platform Backend..."
echo

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "Error: Node.js is not installed"
    echo "Please install Node.js from https://nodejs.org/"
    exit 1
fi

# Check if MongoDB is running
echo "Checking MongoDB connection..."
if ! mongosh --eval "db.runCommand('ping')" &> /dev/null; then
    echo "Warning: MongoDB is not running or not accessible"
    echo "Please start MongoDB service or run: mongod"
    echo
fi

# Check if .env file exists
if [ ! -f .env ]; then
    echo "Warning: .env file not found"
    echo "Please copy env.example to .env and configure your settings"
    echo
fi

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
    if [ $? -ne 0 ]; then
        echo "Error: Failed to install dependencies"
        exit 1
    fi
    echo
fi

# Create uploads directory if it doesn't exist
if [ ! -d "uploads" ]; then
    mkdir uploads
    echo "Created uploads directory"
fi

# Start the server
echo "Starting server..."
echo "Backend will be available at: http://localhost:5000"
echo "API endpoints available at: http://localhost:5000/api"
echo
echo "Press Ctrl+C to stop the server"
echo

npm start
