import './env.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3001;
createApp().listen(port, () => {
  console.log(`Forcom Obiad – API działa na http://localhost:${port}`);
});
