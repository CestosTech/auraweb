import { ItemPopularity } from "./item-popularity";

// jsdom has no layout, so scrolling is a no-op in tests. Node-environment
// tests (tests/api) have no DOM at all.
if (typeof Element !== "undefined") {
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = function () {};
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = function () {};
}

// Catalog lists keep their natural order in tests and send no popularity
// requests. Tests of the ordering itself turn this back on.
ItemPopularity.enabled = false;
