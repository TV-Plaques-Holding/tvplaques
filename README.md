# TVPlaques

This project is to show digital plaques for Buddhist temples on large TVs. It is a React single-page app.

To try it out, run `npm install --legacy-peer-deps` and `npm start` in the project directory.

# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in your browser.

### `npm test`

Launches the test runner in the interactive watch mode.

### `npm run build`

Builds the app for production to the `build` folder and deploys to Azure alpha storage.

Check `deployToProd` task in `package.json` to see a sample command of using Azure command line tools.

# Team
It is developed by Ray Juang (https://github.com/rjuang) and XQ2 (https://github.com/incredibleray).
Code written before 5/5/2023 is collapsed into the first commit.

# Plaque Data
All plaque data are contained in `plaques.json` (generated and uploaded by the separate `plaquePhoto` / importer project, or served via the v2 API when `?v2=1` is enabled).

# Thank you to the devs of the following projects. You made this work possible.
* Create-React-app
* react-grid-gallery
* Bootstrap
* react-bootstrap
* react-player
* react-responsive-carousel
* react-redux, @reduxjs/toolkit
* react-router-dom
* fuzzy-search
* pillow
* react-use-keypress
* material-ui (mui.com)
