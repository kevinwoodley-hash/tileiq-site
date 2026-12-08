// Progressive enhancement: the Shorts links work without JavaScript.
// No YouTube player or third-party thumbnail request is made until the visitor clicks.
let playerApiPromise;
function loadPlayerApi() {
  if (!playerApiPromise) {
    playerApiPromise = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) { resolve(window.YT); return; }
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof previous === 'function') previous();
        resolve(window.YT);
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  return playerApiPromise;
}

document.addEventListener('click', function (event) {
  const link = event.target.closest('a[data-video-id]');
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const id = link.dataset.videoId;
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
  event.preventDefault();
  if (typeof window.gtag === 'function') {
    window.gtag('event', 'tileiq_video_play_request', {video_id: id, video_title: link.dataset.videoTitle, link_location: location.pathname});
  }
  const frame = document.createElement('iframe');
  const origin = encodeURIComponent(location.origin);
  frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&enablejsapi=1&origin=' + origin;
  frame.className = 'video-frame';
  frame.title = link.dataset.videoTitle;
  frame.loading = 'lazy';
  frame.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  link.replaceWith(frame);
  frame.focus();
  // Measure actual playback separately from the user's request to load the player.
  loadPlayerApi().then(YT => {
    let started = false;
    new YT.Player(frame, {events: {onStateChange: function (e) {
      const name = e.data === 1 && !started ? 'tileiq_video_start' :
        e.data === 0 ? 'tileiq_video_complete' : null;
      if (e.data === 1) started = true;
      if (name && typeof window.gtag === 'function') {
        window.gtag('event', name, {video_id: id, video_title: link.dataset.videoTitle, link_location: location.pathname});
      }
    }}});
  }).catch(() => { /* The embedded player and direct YouTube link still work. */ });
});
