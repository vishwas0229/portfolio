# 🚀 Portfolio

An immersive 3D portfolio experience designed to go beyond traditional websites and feel more like an interactive environment.

---

## ✨ Overview

This project is built as an interactive 3D desk scene where users can explore, interact, and experience my work in a unique way.

Inspired by indie game-style environments, every object in the scene has a purpose — making the portfolio feel engaging rather than static.

---

## 🎮 Features

- 🖱️ Interactive 3D desk environment  
- 📂 Clickable objects with meaningful interactions  
- 🎯 Built-in mini-game with multiple difficulty levels  
- 🤖 Smart AI opponent for engaging gameplay  
- 📄 "Simple View" mode for clean resume experience  
- 📱 Optimized mobile experience with custom camera angles  
- 💬 MySQL-backed contact and feedback system  

---

## 🧠 What I Explored

While building this project, I focused on:

- 3D web development  
- Camera transitions and animations  
- Interactive object logic  
- Responsive UI design  
- User interaction & experience design  

---

## 🛠️ Tech Stack

- HTML, CSS, JavaScript  
- Three.js  
- Font Awesome  
- Inter Variable via Fontsource
- Node.js + MySQL  

---

## 🎯 Purpose

The goal of this project is to create a portfolio that feels like an experience rather than just a website — something users can explore instead of simply scrolling through.

---

## ⚠️ Note

- For the best experience, use a desktop browser 

---

## 🎥 Demo Video

👉 .[Click here](https://lnkd.in/p/dWTi2yV8)

## 📌 Status

🚧 Phase 1 Completed — More features and improvements coming soon.

---

## 👤 Author

**Rahul**
Aspiring App Developer | 3D Web Enthusiast  

---

## ⭐ Support

If you like this project, consider giving it a ⭐ on GitHub!


## Rahul Profile

- Goal: App Development
- GitHub: https://github.com/vishwas0229
- Projects: DSA_Problems, e-Karamchari
- Focus: C/C++, Python, React Native, PHP, JavaScript, MySQL, Cyber Security, AI/ML


## Projects

- [DSA Problems](https://github.com/vishwas0229/DSA_Problems)
- [e-Karamchari](https://github.com/vishwas0229/e-Karamchari) — [Live Demo](https://ekaramchari.netlify.app/)
- [Portfolio](https://github.com/vishwas0229/portfolio)

## Run locally with Node.js and MySQL

Install Node.js 22.9 or newer and MySQL 8 or newer. Start your local MySQL service. The portfolio and API run together on `127.0.0.1`. Fonts, icons and Three.js are installed with npm. Live GitHub and LeetCode data, the contribution graph and external links need internet access.

### First run on Windows

In Command Prompt, open the project folder and run these commands.

```cmd
npm ci
if not exist .env copy .env.example .env
notepad .env
```

Set `DATABASE_URL` to your local MySQL connection. Replace the username and password with your own values and URL-encode special characters in the password.

```dotenv
DATABASE_URL=mysql://portfolio:your_password@127.0.0.1:3306/portfolio
DB_SERVER_PUBLIC_KEY_PATH="C:/ProgramData/MySQL/MySQL Server 8.4/Data/public_key.pem"
```

Use the actual path of your local MySQL server's `public_key.pem`. To locate the data directory, run `SELECT @@datadir;` in MySQL. The example shows one Windows installation. If your account does not require a server key, you can leave the path blank.

The MySQL account needs access to the `portfolio` database. If you need a new account, run these statements once in a local MySQL administrator session after choosing a private password.

```sql
CREATE USER 'portfolio'@'localhost' IDENTIFIED BY 'your_password';
GRANT CREATE, SELECT, INSERT, UPDATE, DELETE ON portfolio.* TO 'portfolio'@'localhost';
```

Save `.env` and run the following from the project folder.

```cmd
npm run db:setup
npm start
```

The setup command creates the schema and initial records in a new or empty database. For an existing installation, it adds the profile table if missing and keeps all existing records. It stops if any of the original five tables are missing. Data stored in a separate MySQL instance stays there until you transfer it.

- [Portfolio](http://localhost:8888/)
- [Admin panel](http://localhost:8888/admin/)
- [Database health](http://localhost:8888/api/health?deep=1)

On a fresh installation, sign in with `admin@localhost` and `Admin@12345678`. Change the password under Account. Leave `ADMIN_SESSION_SECRET` empty for fresh sessions on restart or set a private random value of at least 32 characters. Keep `.env` private.

### Using the portfolio

Open **Profile** on the home screen or the 3D desk to see your resume and work side by side. On smaller screens, switch between **Resume** and **Work**. Scan or tap the social QR codes to open the profiles. The browser creates them locally with the installed QR library.

Open the resume, contact form, profile stats or game from the home screen. These sections work without WebGL. Use **Print / Save PDF** in the resume to open the system print dialog.

**Explore 3D desk** loads the scene on demand. On a phone, swipe or use the arrows to move between objects. Tap the label to open a section. On a desktop, drag to look around and scroll to zoom. **Back to desk** exits globe view. **Home** stops rendering and returns to the quick links.

### Editing your profile

After updating an existing checkout, stop the local server and run `npm ci --prefer-offline`, `npm run db:setup` and `npm start`. Keep the existing `.env`.

Sign in at [Admin](http://localhost:8888/admin/) and select **Profile**. Edit the home page, photo, resume, skills, education, custom sections, contact details, social links and visibility settings. Choose **Save profile**, then open **View portfolio** or refresh the site. **Projects** and **Certificates** have separate controls for editing, publishing and ordering entries.

The first save copies the defaults, including the GitHub and LeetCode usernames from `.env`, into MySQL. Later edits use the saved usernames. Profile content, including the contact email behind its optional display label, is public to the local site. Visibility settings control which panels appear. Keep private information out of these fields.

### Later runs

Start MySQL, then run `npm start`. Stop the Node server with Ctrl+C.

### Checks

```sh
npm run check
npm audit --omit=dev
npm run test:layout
```

The layout suite uses installed Google Chrome or the executable specified by `CHROME_PATH`. It starts a separate loopback server and uses test responses for the API, so it can run without a database. It checks phone, landscape, tablet and desktop sizes, admin navigation, keyboard focus, and the WebGL fallback. Set `CHECK_WEBGL=1` to exercise the rendered desk, all four objects and orientation changes as well.

CI tests the app against the runner's own MySQL service, including login, profile updates, projects, certificates, contact messages and analytics.
