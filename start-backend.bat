@echo off
echo Starting AI Social Media Platform Backend...
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Error: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

REM Check if MongoDB is running
echo Checking MongoDB connection...
mongosh --eval "db.runCommand('ping')" >nul 2>&1
if %errorlevel% neq 0 (
    echo Warning: MongoDB is not running or not accessible
    echo Please start MongoDB service or run: mongod
    echo.
)

REM Check if .env file exists
if not exist .env (
    echo Warning: .env file not found
    echo Please copy env.example to .env and configure your settings
    echo.
)

REM Install dependencies if node_modules doesn't exist
if not exist node_modules (
    echo Installing dependencies...
    npm install
    if %errorlevel% neq 0 (
        echo Error: Failed to install dependencies
        pause
        exit /b 1
    )
    echo.
)

REM Create uploads directory if it doesn't exist
if not exist uploads (
    mkdir uploads
    echo Created uploads directory
)

REM Start the server
echo Starting server...
echo Backend will be available at: http://localhost:5000
echo API endpoints available at: http://localhost:5000/api
echo.
echo Press Ctrl+C to stop the server
echo.

npm start

pause
