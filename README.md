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
- GSAP (Animations)  
- Font Awesome  
- Google Fonts  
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

## Run locally

The Node server serves only `_public/` and handles `/api/*` on the same origin. Both startup options use MySQL. The database is local to this setup. Existing cloud records are not copied or deleted. Fonts, script CDNs and live profile statistics still use the internet.

### Docker Compose (recommended)

From the repository root with Docker running, start the app and MySQL together.

```sh
docker compose up -d --wait
```

- [Portfolio](http://localhost:8888/)
- [Admin panel](http://localhost:8888/admin/)
- [Database health](http://localhost:8888/api/health?deep=1)

The app port is published only on 127.0.0.1. MySQL stays on the Compose network. On first startup the database loads `docs/mysql.sql` and `docs/mysql-seed.sql`. The initial admin is `admin@localhost` with password `Admin@12345678`. Change it under Account. Existing volumes retain their credentials and data.

Use `docker compose logs -f app` to view logs and `docker compose down` to stop the stack while keeping the database. To customize credentials before first startup, copy `.env.docker.example` to `.env` and replace the placeholders. The Node container mounts local source files read-only and installs locked dependencies in memory at startup. No application image is built.

### Node.js with an existing local MySQL server

Use Node.js 22.9 or newer and MySQL 8. Start only one copy of the app on port 8888. In a MySQL client, run `SOURCE docs/mysql.sql;` and `SOURCE docs/mysql-seed.sql;` from the repository root for a fresh database. Give a local MySQL user access to the portfolio database.

Copy `.env.example` to `.env`. Set `DATABASE_URL` to a loopback MySQL URL. Leave `ADMIN_SESSION_SECRET` empty for a fresh session key on every restart or use a private random string of at least 32 characters. Keep this file private.

```sh
npm ci
npm start
```

### Checks

```sh
npm run check
npm audit --omit=dev
```

The CI workflow runs the local tests and exercises sign-in, contact messages, projects, certificates and analytics on a disposable MySQL volume. It has read-only access to repository contents.
