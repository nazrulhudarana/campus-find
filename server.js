const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
require('dotenv').config();

const appConfig = require('./config/appConfig');
const connectDB = require('./config/db');
const apiRoutes = require('./routes');
const { errorHandler } = require('./middleware/errorMiddleware');
const { startMeetupReminderJob } = require('./services/meetupReminderService');

const createApp = () => {
  const app = express();

  app.use(cors());
  app.use(morgan('dev'));
  app.use(express.json({ limit: appConfig.jsonLimit }));
  app.use(express.urlencoded({ extended: true, limit: appConfig.jsonLimit }));

  app.use('/uploads', express.static(appConfig.paths.uploads));
  app.use(express.static(appConfig.paths.publicDir));

  app.use('/api', apiRoutes);
  app.use(errorHandler);

  return app;
};

const app = createApp();

if (require.main === module) {
  app.listen(appConfig.port, appConfig.host, () => {
    console.log(
      `Server running on http://127.0.0.1:${appConfig.port} and http://192.168.0.6:${appConfig.port}`
    );
    connectDB();
    startMeetupReminderJob();
  });
}

module.exports = { app, createApp };
