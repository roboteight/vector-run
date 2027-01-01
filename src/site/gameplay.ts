/* The Game play page (gameplay.html, served at /gameplay): the videos are all in the page and play without this script, which only stops one when you
   start another. */
import './theme.scss';
import './site.css';
import './gameplay.css';
import { initAnalytics } from '../analytics';
import { showFace } from '../face';
import { menuBar } from './bar';

initAnalytics();
menuBar();
showFace();
for (const y of document.querySelectorAll('.year')) y.textContent = String(new Date().getFullYear());

const scenes = [...document.querySelectorAll('video')];
for (const v of scenes)
  v.addEventListener('play', () => {
    for (const o of scenes) if (o !== v) o.pause();
  });
