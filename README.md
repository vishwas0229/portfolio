# Rahul’s portfolio

A Node.js and MySQL portfolio with a Three.js desk, a two-page Profile, a printable resume with social QR codes, GitHub and LeetCode activity, a contact form and a local admin dashboard.

The home screen and resume also work without WebGL. The app loads the 3D scene on demand. Fonts, icons, QR codes and Three.js run locally. Live profile statistics and external links use the internet.

## Update an existing checkout

Stop the portfolio server, open Command Prompt in the repository and run the following commands. Keep your current `.env`.

```cmd
git pull --ff-only origin main
npm ci --prefer-offline --ignore-scripts --no-audit --no-fund
npm run db:setup
npm start
```

After setup, start MySQL and use `npm start` for normal local runs. The default address is [http://localhost:8888](http://localhost:8888/). Set `PORT` in `.env` to use another port.

## First run on Windows

Install Node.js 22.9 or newer and MySQL 8 or newer. Start MySQL. From the project folder, run these commands.

```cmd
npm ci --prefer-offline --ignore-scripts --no-audit --no-fund
if not exist .env copy .env.example .env
notepad .env
```

If you need a new local database user, choose a private password and run the following in a MySQL administrator session.

```sql
CREATE USER 'portfolio'@'localhost' IDENTIFIED BY 'your_password';
GRANT CREATE, SELECT, INSERT, UPDATE, DELETE ON portfolio.* TO 'portfolio'@'localhost';
SELECT @@datadir;
```

Set the connection in `.env`. URL-encode special characters in the password. If your MySQL instance uses a server public key, point to the actual `public_key.pem` in the data directory. The path below is an example.

```dotenv
DATABASE_URL=mysql://portfolio:your_password@127.0.0.1:3306/portfolio
DB_SERVER_PUBLIC_KEY_PATH="C:/ProgramData/MySQL/MySQL Server 8.4/Data/public_key.pem"
```

Keep credentials and keys out of Git. Leave `ADMIN_SESSION_SECRET` empty for fresh sessions on restart or use a private random value of at least 32 characters.

```cmd
npm run db:setup
npm start
```

Setup uses [mysql.sql](docs/mysql.sql) for all six tables and [mysql-seed.sql](docs/mysql-seed.sql) for a fresh database only. Existing installations retain their records. Setup adds a missing profile table and checks for the admin session version column. Very old installations missing this column need a one-time ALTER permission on the admins table. Setup stops if an existing database is missing any of the five original tables.

- [Database health](http://localhost:8888/api/health?deep=1)
- [Admin dashboard](http://localhost:8888/admin/)

On a fresh installation, sign in with `admin@localhost` and `Admin@12345678`. Change the password under **Account** before sharing the site. Existing admin credentials stay unchanged.

## Share a temporary portfolio link

Local startup never opens a tunnel. To keep another project running on its existing ngrok link, use a separate Cloudflare Quick Tunnel for the portfolio. The preview command uses [scripts/portfolio-preview.cjs](scripts/portfolio-preview.cjs) from this repository. It needs no separate router download.

1. Install the Cloudflare CLI once with `winget install -e --id Cloudflare.cloudflared`. Open a new Command Prompt so Windows can find `cloudflared`.
2. Keep `npm start` running in the portfolio folder.
3. In a second Command Prompt in the same folder, run the command below.

```cmd
npm run preview
```

Share the HTTPS address ending in `trycloudflare.com` printed by the CLI. The link changes when you restart the preview. Press Ctrl+C in the preview window to stop sharing. The original portfolio server and any separate store tunnel can keep running.

Anyone with the link can view published content, including the contact email behind its display label, submit feedback and trigger analytics. The preview excludes the dashboard, admin APIs and editing routes. Pointing a tunnel directly at the application port skips this filter. Review public content before sharing.

If you already have a second reserved ngrok hostname and the ngrok CLI, use `npm run preview -- your-second-name.ngrok.app` instead. Replace the hostname with your own. Leave the first app’s domain alone.

## Edit the site

Use **Admin → Profile** to edit the home page, photo, resume, social accounts, skills, education, custom sections and visibility. Save, then refresh the public site. The first save takes the GitHub and LeetCode usernames from the editor, initially filled from `.env`. **Projects** and **Certificates** have separate publishing and ordering controls.

Open **Profile** on the home screen or the desk. On a phone, switch between **Resume** and **Work**. Use **View resume → Print / Save PDF** for a printable copy. Social QR codes can be tapped or scanned.

## Checks

```cmd
npm run check
npm audit --omit=dev
npm run test:layout
```

The layout suite uses Chrome or the executable specified by `CHROME_PATH`. It runs on loopback with test API responses. Set `CHECK_WEBGL=1` to exercise the rendered 3D desk as well. Automated checks use a separate MySQL service in CI. Tests do not start a public tunnel.

## About Rahul

App developer working with React Native, JavaScript, PHP, MySQL, C/C++ and Python.

[GitHub](https://github.com/vishwas0229) · [Desk demo](https://lnkd.in/p/dWTi2yV8) · [DSA Problems](https://github.com/vishwas0229/DSA_Problems) · [e-Karamchari](https://github.com/vishwas0229/e-Karamchari) · [Live demo](https://ekaramchari.netlify.app/)
