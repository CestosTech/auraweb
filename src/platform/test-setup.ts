// jsdom has no layout, so scrolling is a no-op in tests. Node-environment
// tests (tests/api) have no DOM at all.
if (typeof Element !== "undefined") {
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = function () {};
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = function () {};
}
