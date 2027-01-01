# Homestead family hub

A family calendar, chore chart, shopping list, house board, animal and garden log, and photo album for a wall tablet.
GitHub Pages runs the site. Firebase (free plan) keeps the shared lists and photos.

This repository is public on a free GitHub plan. Never put passwords, addresses or phone numbers in these files.
What the family types into the hub is kept in Firebase, behind the sign-in, not here.

## 1. Put the site on GitHub

1. On GitHub, create a new **public** repository named `homestead-hub`.
2. Choose **Add file > Upload files**, drag in everything from this folder (the files, not the folder), and commit.
3. Open **Settings > Pages**. Under **Source** choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.
4. After a minute or two the site is at `https://scrompy-doo.github.io/homestead-hub/`.

The hub already works at this point, but each device keeps its own separate lists until step 2 is done.

## 2. Share the lists with Firebase

At https://console.firebase.google.com :

1. **Create a project** on the free Spark plan. Analytics is not needed.
2. Open **Authentication**, turn on **Email/Password**, then under **Users** add one family login. Use an email you own and a password you use nowhere else.
3. In **Authentication > Settings > User actions**, turn off **Enable create (sign-up)**.
4. Open **Firestore Database** and create a database in **production mode**, in a location near you.
5. On its **Rules** tab, replace everything with the contents of `firestore.rules`, change `family@example.com` to your login's email **there**, and publish.
6. In **Project settings > General > Your apps**, add a **Web app**. Copy the lines inside `firebaseConfig = { ... }`.
7. On GitHub, edit `config.js`, paste those lines between the braces, and commit.

Open the site, sign in once on each device, and everything syncs.

## 3. Put it on the tablet

Open the site in the browser, choose **Add to Home Screen**, and open it from that icon. Sign in there.
Set the tablet's screen to stay on, and keep it plugged in.

## Updating

Commit changes to `main`, and change `HUB_VERSION` near the top of `index.html` each time.
On the hub's Home page, **Check for updates** installs the new version. The hub also looks every 30 minutes and
installs by itself while it is asleep. GitHub can take a few minutes to publish a change. Updates never touch your lists or photos.

## Files

| File | What it does |
|---|---|
| `index.html` | The whole hub |
| `config.js` | Your Firebase details |
| `storage.js` | Saving, sign-in and photos |
| `update.js` | The update button |
| `firestore.rules` | Who may read and write, to paste into Firebase |
| `manifest.webmanifest`, `icon-*.png` | Home Screen icon |
| `cody-mushroom*.webp` | Cody's mushroom character and badge |
