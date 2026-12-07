import { appDestination, mediaSource, playbackTime } from './intro-core.mjs';

for (const link of document.querySelectorAll('[data-app-link]')) link.href = appDestination(location.search);

const video = document.querySelector('#intro-video');
const frame = document.querySelector('#video-shell');
const placeholder = document.querySelector('#video-placeholder');
const controls = document.querySelector('#video-controls');
const status = document.querySelector('#video-status');
const play = document.querySelector('#video-play');
const mute = document.querySelector('#video-mute');
const seek = document.querySelector('#video-seek');
const fullScreen = document.querySelector('#video-fullscreen');
const captionsButton = document.querySelector('#video-captions');
let available = false;

function failVideo() {
  available = false;
  video.pause();
  video.hidden = true;
  controls.hidden = true;
  placeholder.hidden = false;
  frame.dataset.hasVideo = 'false';
  document.querySelector('#preview-label').textContent = 'הכניסה למערכת זמינה';
  document.querySelector('#video-placeholder-title').textContent = 'הסרטון אינו זמין כרגע';
  document.querySelector('#video-placeholder-text').textContent = 'אפשר לנסות שוב מאוחר יותר, או להיכנס ישירות למערכת ולהכיר את הכלים.';
  status.textContent = 'ניגון הסרטון אינו זמין כרגע. עדיין אפשר להיכנס ל־ASAF PRO בכל שלב.';
}

function syncPlayback() {
  const paused = video.paused || video.ended;
  document.querySelector('#play-icon').setAttribute('href', paused ? '#icon-play' : '#icon-pause');
  document.querySelector('#play-label').textContent = paused ? (video.ended ? 'ניגון מחדש' : 'ניגון') : 'השהיה';
  play.setAttribute('aria-label', paused ? 'הפעלת הסרטון' : 'השהיית הסרטון');
}

async function togglePlayback() {
  if (!available) return;
  if (video.paused || video.ended) {
    try { await video.play(); }
    catch { status.textContent = 'לא ניתן היה להפעיל את הסרטון. נסו שוב, או היכנסו ישירות למערכת.'; }
  } else video.pause();
}

play.addEventListener('click', togglePlayback);
video.addEventListener('click', togglePlayback);
video.addEventListener('play', syncPlayback);
video.addEventListener('pause', syncPlayback);
video.addEventListener('ended', () => {
  syncPlayback();
  status.textContent = 'רוצים להכיר את הכלים בעצמכם? אפשר להיכנס ל־ASAF PRO מהכפתור.';
});
video.addEventListener('timeupdate', () => {
  document.querySelector('#current-time').textContent = playbackTime(video.currentTime);
  if (Number.isFinite(video.duration) && video.duration > 0) seek.value = String(Math.round(video.currentTime / video.duration * 1000));
});
seek.addEventListener('input', () => {
  if (Number.isFinite(video.duration) && video.duration > 0) video.currentTime = Number(seek.value) / 1000 * video.duration;
});
mute.addEventListener('click', () => { video.muted = !video.muted; });
video.addEventListener('volumechange', () => {
  mute.setAttribute('aria-pressed', String(video.muted));
  mute.setAttribute('aria-label', video.muted ? 'הפעלת קול בסרטון' : 'השתקת הסרטון');
  document.querySelector('#mute-label').textContent = video.muted ? 'הפעלת קול' : 'השתקה';
});
document.querySelector('#video-speed').addEventListener('change', event => { video.playbackRate = Number(event.target.value); });

// Fullscreen the wrapper, so its site-entry link stays inside the fullscreen view.
if (frame.requestFullscreen || frame.webkitRequestFullscreen) {
  fullScreen.hidden = false;
  fullScreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
      } else await (frame.requestFullscreen?.() ?? frame.webkitRequestFullscreen?.());
    } catch { status.textContent = 'מסך מלא אינו זמין במכשיר הזה. אפשר להמשיך לצפות בתוך הדף.'; }
  });
  const syncFullscreen = () => {
    const active = document.fullscreenElement === frame || document.webkitFullscreenElement === frame;
    fullScreen.setAttribute('aria-label', active ? 'יציאה ממסך מלא' : 'מסך מלא');
    document.querySelector('#fullscreen-label').textContent = active ? 'יציאה ממסך מלא' : 'מסך מלא';
  };
  document.addEventListener('fullscreenchange', syncFullscreen);
  document.addEventListener('webkitfullscreenchange', syncFullscreen);
}

async function loadVideo() {
  let settings;
  try {
    const response = await fetch(new URL('./video.json', import.meta.url), { cache: 'no-cache' });
    if (!response.ok) return;
    settings = await response.json();
  } catch { return; }
  const source = mediaSource(settings?.src, location.href);
  if (!source) return;
  const poster = mediaSource(settings.poster, location.href);
  if (poster) video.poster = poster;
  const captionSource = mediaSource(settings.captions, location.href);
  if (captionSource) {
    const track = document.createElement('track');
    track.kind = 'captions'; track.label = 'עברית'; track.srclang = 'he'; track.src = captionSource;
    video.append(track);
    captionsButton.hidden = false;
    captionsButton.addEventListener('click', () => {
      if (!video.textTracks[0]) return;
      const showing = video.textTracks[0].mode !== 'showing';
      video.textTracks[0].mode = showing ? 'showing' : 'disabled';
      captionsButton.setAttribute('aria-pressed', String(showing));
    });
  }
  video.addEventListener('error', failVideo);
  video.addEventListener('loadedmetadata', () => {
    available = true;
    play.disabled = false;
    seek.disabled = !(Number.isFinite(video.duration) && video.duration > 0);
    document.querySelector('#duration').textContent = playbackTime(video.duration);
    placeholder.hidden = true;
    status.textContent = 'אפשר להיכנס למערכת בכל שלב באמצעות כפתור הכניסה, גם בזמן הצפייה.';
  }, { once: true });
  controls.hidden = false;
  video.controls = false;
  video.hidden = false;
  frame.dataset.hasVideo = 'true';
  document.querySelector('#video-placeholder-title').textContent = 'מכינים את הסרטון לצפייה';
  document.querySelector('#video-placeholder-text').textContent = 'אפשר להיכנס למערכת גם בזמן הטעינה.';
  document.querySelector('#preview-label').textContent = 'סרטון היכרות עם ASAF PRO';
  status.textContent = 'טוען את סרטון ההיכרות…';
  video.src = source;
}

loadVideo();
