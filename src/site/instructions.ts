/* The instruction booklet (instructions.html, served at /instructions). Everything is in the page: this only brings in its styles. */
import './theme.scss';
import './site.css';
import './instructions.css';
import { initAnalytics } from '../analytics';
import { showFace } from '../face';
import { menuBar } from './bar';

initAnalytics();
menuBar();
showFace();
