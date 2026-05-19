# 🎨 Fun with Suga

A real-time multiplayer drawing & guessing game — like skribbl.io but yours!  
Built with HTML · CSS · Vanilla JS · Firebase Realtime Database.

---

## 📁 File Structure

```
fun-with-suga/
├── index.html        ← Main HTML (all screens)
├── style.css         ← Dark neon theme
├── script.js         ← Game logic (ES Module)
├── firebase.js       ← Firebase SDK + config
├── README.md         ← This file
└── assets/
    ├── sounds/       ← (sounds are generated via Web Audio API — no files needed)
    └── images/       ← (optional: add a favicon here)
```

---

## 🔥 STEP 1 — Firebase Setup (5 minutes)

### 1.1 — Get your Database URL

1. Go to [https://console.firebase.google.com](https://console.firebase.google.com)
2. Click your project **fun-with-suga**
3. In the left sidebar click **Build → Realtime Database**
4. Click **"Create database"**
5. Choose **"Start in test mode"** (we'll secure it next)
6. Select a region closest to you → Click **Enable**
7. You'll see a URL like:
   ```
   https://fun-with-suga-default-rtdb.firebaseio.com/
   ```
8. **Copy this URL**

### 1.2 — Paste your Database URL

Open `firebase.js` and find this line:

```js
databaseURL: "https://fun-with-suga-default-rtdb.firebaseio.com",
```

Replace it with your actual database URL from step 1.7.  
*(It's already set above — just verify it matches your Firebase console.)*

---

## 🔐 STEP 2 — Database Security Rules

In Firebase Console → Realtime Database → **Rules** tab, paste:

```json
{
  "rules": {
    "rooms": {
      "$roomCode": {
        ".read": true,
        ".write": true,
        "players": {
          "$playerId": {
            ".read": true,
            ".write": true
          }
        },
        "messages": {
          ".read": true,
          ".write": true
        },
        "drawing": {
          ".read": true,
          ".write": true
        },
        "meta": {
          ".read": true,
          ".write": true
        },
        "timer": {
          ".read": true,
          ".write": true
        }
      }
    }
  }
}
```

Click **Publish**.

> ⚠️ These rules allow open access — fine for a friend game.  
> For a public app, add auth-based rules later.

---

## 💻 STEP 3 — Run Locally in VS Code

### Option A — Live Server (recommended)

1. Open the folder in VS Code
2. Install the **Live Server** extension (by Ritwick Dey)
3. Right-click `index.html` → **Open with Live Server**
4. Opens at `http://127.0.0.1:5500`

### Option B — VS Code Go Live Button

Click the **Go Live** button in the bottom-right status bar.

> ℹ️ You **cannot** just open `index.html` by double-clicking — it uses  
> ES Modules (`type="module"`) which require a local server.

---

## 🌐 STEP 4 — Deploy to GitHub Pages (free hosting)

### 4.1 — Create a GitHub repository

1. Go to [https://github.com/new](https://github.com/new)
2. Name it `fun-with-suga` (or anything)
3. Set it to **Public**
4. Click **Create repository**

### 4.2 — Push your code

```bash
cd fun-with-suga
git init
git add .
git commit -m "🎨 Initial commit — Fun with Suga"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/fun-with-suga.git
git push -u origin main
```

### 4.3 — Enable GitHub Pages

1. Go to your repo → **Settings** → **Pages**
2. Under **Source** select: `Deploy from a branch`
3. Branch: `main` / folder: `/ (root)`
4. Click **Save**
5. Your site will be live at:  
   `https://YOUR_USERNAME.github.io/fun-with-suga/`

### 4.4 — Share with friends!

Send them your GitHub Pages URL. They open it, enter a nickname, and join with your room code. That's it!

---

## 🎮 How to Play

| Step | Action |
|------|--------|
| 1 | Enter your nickname on the landing page |
| 2 | Click **Create Room** to host, or **Join Room** with a code |
| 3 | Share the 6-letter room code with friends |
| 4 | Host clicks **Start Game** when everyone is ready |
| 5 | The drawer sees the word — others guess in the chat |
| 6 | Correct guess = points! Drawer also earns points |
| 7 | Timer counts down 60 seconds per round |
| 8 | After 3 rounds the winner is announced with confetti 🎉 |

---

## 🛠️ Customisation Tips

| What | Where |
|------|-------|
| Word list | `WORDS` array in `script.js` line ~14 |
| Number of rounds | `totalRounds: 3` in `startGame()` function |
| Timer duration | `kickOffRound(... 60)` — change 60 to any seconds |
| Max players | Check in `join-confirm-btn` handler: `if (pCount >= 5)` |
| Colors / theme | CSS variables at top of `style.css` |
| Fonts | Google Fonts link in `index.html` `<head>` |

---

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| "Firebase: No Firebase App" | Make sure `databaseURL` is set in `firebase.js` |
| Drawing not syncing | Check Realtime Database is created (not Firestore) |
| CORS error on open | Use Live Server, not file:// protocol |
| Room not found | Double-check the 6-letter code (case-sensitive: uppercase) |
| Sounds not playing | Click anywhere on the page first (browser autoplay policy) |

---

## 🆓 Free Plan Limits (Firebase Spark)

- Simultaneous connections: 100
- Storage: 1 GB
- Download: 10 GB/month
- **More than enough for friend groups!**

---

Made with ❤️ — Fun with Suga 🎨
