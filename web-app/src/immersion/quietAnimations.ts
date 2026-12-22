// Import this before React creates its root.
//
// React subscribes to every DOM event, `animationiteration` included. While anything in the page
// listens for it, the browser has to wake the main thread around each lap of each endless CSS
// animation (bulbs, flames, pulses…) just to be able to fire it: with nobody touching the phone that
// was 40 main-thread frames per second, a third of the CPU of a slow phone, competing with every
// tap and scroll. Nothing in the app uses the event, so nobody gets to listen for it, and those
// animations run on the GPU alone.
const add = EventTarget.prototype.addEventListener;
EventTarget.prototype.addEventListener = function (
  this: EventTarget,
  type: string,
  listener: EventListenerOrEventListenerObject | null,
  options?: boolean | AddEventListenerOptions,
) {
  if (type === 'animationiteration' || type === 'webkitAnimationIteration') return;
  return add.call(this, type, listener, options);
};

export {};
