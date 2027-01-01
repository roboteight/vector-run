/* The soundtrack page (soundtrack.html, served at /soundtrack): the songs are all in the page and play without this
   script, which only stops one when you start another. */
import './theme.scss';
import './site.css';
import './soundtrack.css';
import { initAnalytics } from '../analytics';
import { showFace } from '../face';
import { menuBar } from './bar';

initAnalytics();
menuBar();
showFace();
for (const y of document.querySelectorAll('.year')) y.textContent = String(new Date().getFullYear());

const songs = [...document.querySelectorAll('audio')];
for (const a of songs)
  a.addEventListener('play', () => {
    for (const b of songs) if (b !== a) b.pause();
  });
