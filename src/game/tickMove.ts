/* Dev server only: the play-anything page's ticks, moved along once now that the Dune sea is sector 11 (and the sector whose boss changed cleared), so
   nothing new starts out ticked. */
try {
  if (!localStorage.getItem('ticks-dunes')) {
    for (let n = 16; n > 11; n--) localStorage.setItem(`played-sector-${n}`, localStorage.getItem(`played-sector-${n - 1}`) ?? '0');
    for (const n of [3, 4, 5, 6, 7, 8, 9, 11]) localStorage.setItem(`played-sector-${n}`, '0');
    localStorage.setItem('ticks-dunes', '1');
  }
  /* (and once more for the Frozen moon, sector 12) */
  if (!localStorage.getItem('ticks-moon')) {
    for (let n = 17; n > 12; n--) localStorage.setItem(`played-sector-${n}`, localStorage.getItem(`played-sector-${n - 1}`) ?? '0');
    localStorage.setItem('played-sector-12', '0');
    localStorage.setItem('ticks-moon', '1');
  }
  /* (and for the Ice caves, sector 13) */
  if (!localStorage.getItem('ticks-caves')) {
    for (let n = 18; n > 13; n--) localStorage.setItem(`played-sector-${n}`, localStorage.getItem(`played-sector-${n - 1}`) ?? '0');
    localStorage.setItem('played-sector-13', '0');
    localStorage.setItem('ticks-caves', '1');
  }
  /* (and for the Hive city, sector 14) */
  if (!localStorage.getItem('ticks-hive')) {
    for (let n = 19; n > 14; n--) localStorage.setItem(`played-sector-${n}`, localStorage.getItem(`played-sector-${n - 1}`) ?? '0');
    localStorage.setItem('played-sector-14', '0');
    localStorage.setItem('ticks-hive', '1');
  }
} catch {
  /* storage blocked */
}
export {};
