# Complete Setup Guide for Non-Developers

This guide will walk you through every step to get GetHelp running on your Mac. Just copy and paste the commands!

---

## Step 1: Install Homebrew (Package Manager)

Homebrew makes it easy to install software on Mac.

**Open Terminal** (press `Cmd + Space`, type "Terminal", press Enter)

Copy and paste this command, then press Enter:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

- It will ask for your Mac password (the one you use to login)
- Type it and press Enter (you won't see the password as you type - this is normal!)
- Press Enter when it asks you to continue
- Wait for it to finish (takes 2-5 minutes)

**After installation completes**, you might see a message about adding Homebrew to your PATH. If you see commands like this:

```bash
echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
eval "$(/opt/homebrew/bin/brew shellenv)"
```

Copy and paste those commands one by one.

---

## Step 2: Install Node.js

Node.js is needed to run the backend server.

Copy and paste this command:

```bash
brew install node
```

Press Enter and wait (takes 1-2 minutes).

**Verify it worked:**
```bash
node --version
```

You should see something like `v20.x.x` or `v18.x.x`

---

## Step 3: Install PostgreSQL (Database)

Copy and paste this command:

```bash
brew install postgresql@15
```

Press Enter and wait (takes 2-3 minutes).

**Start PostgreSQL:**
```bash
brew services start postgresql@15
```

**Verify it's running:**
```bash
pg_isready
```

You should see: `/tmp:5432 - accepting connections`

---

## Step 4: Install Redis (Cache)

Copy and paste this command:

```bash
brew install redis
```

Press Enter and wait (takes 1-2 minutes).

**Start Redis:**
```bash
brew services start redis
```

**Verify it's running:**
```bash
redis-cli ping
```

You should see: `PONG`

---

## Step 5: Navigate to the Backend Folder

```bash
cd /Users/sowndarkumar/Cursor/GetHelp/backend
```

---

## Step 6: Run the Automated Setup

This single command does everything else automatically!

```bash
./setup.sh
```

**What this does:**
- ✅ Checks if everything is installed
- ✅ Creates the database
- ✅ Installs all code dependencies
- ✅ Sets up configuration
- ✅ Creates database tables
- ✅ Adds sample data (admin user, services, etc.)
- ✅ Starts the server

**Wait for it to complete** (takes 2-3 minutes the first time).

---

## ✅ Success!

When you see:
```
🚀 Server is running on port 3000
```

**Your backend is running!** 🎉

---

## 🧪 Test It

**Open a new Terminal window** (keep the server running in the first one).

Test the health check:
```bash
curl http://localhost:3000/health
```

You should see:
```json
{
  "success": true,
  "message": "GetHelp API is running",
  ...
}
```

---

## 📝 Login Credentials

After setup, you can login with:
- **Email:** admin@demo.com
- **Password:** admin123

---

## 🛑 How to Stop the Server

In the Terminal window where the server is running:
- Press `Ctrl + C`

---

## 🔄 How to Start Again Later

Just run:
```bash
cd /Users/sowndarkumar/Cursor/GetHelp/backend
npm run dev
```

---

## 🆘 If Something Goes Wrong

### "Command not found: brew"
You need to install Homebrew first (Step 1)

### "Command not found: node"
Run: `brew install node`

### "Connection refused" or "Database error"
Make sure PostgreSQL and Redis are running:
```bash
brew services start postgresql@15
brew services start redis
```

### "Port 3000 already in use"
Something else is using port 3000. Either:
1. Stop that program, or
2. Change the port:
   ```bash
   echo "PORT=3001" >> .env
   ```

### Still stuck?
1. Take a screenshot of the error
2. Share it with me
3. I'll help you fix it!

---

## 📊 View Your Database (Optional)

To see your data in a nice interface:

```bash
cd /Users/sowndarkumar/Cursor/GetHelp/backend
npm run prisma:studio
```

Opens a web interface at http://localhost:5555

---

## 🎯 Summary of Commands

**One-time setup:**
```bash
# Install Homebrew
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install everything
brew install node postgresql@15 redis

# Start services
brew services start postgresql@15
brew services start redis

# Setup and run
cd /Users/sowndarkumar/Cursor/GetHelp/backend
./setup.sh
```

**Daily use (after initial setup):**
```bash
cd /Users/sowndarkumar/Cursor/GetHelp/backend
npm run dev
```

That's it! 🚀
