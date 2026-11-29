/*
 * SITE-WIDE PROFILE LOCATION
 * Update city, state and country here. All elements marked data-current-location
 * across the portfolio will update automatically. Use an empty state if needed.
 */
window.SITE_CONFIG = {
  location: {
    city: "Hyderabad",
    state: "Telangana",
    country: "India"
  }
};

(function () {
  "use strict";
  var location = window.SITE_CONFIG && window.SITE_CONFIG.location;
  if (!location) return;

  var city = String(location.city || "").trim();
  var state = String(location.state || "").trim();
  var country = String(location.country || "").trim();
  var full = [city, state, country].filter(Boolean).join(", ");
  var short = [city, country].filter(Boolean).join(", ");
  var cityState = [city, state].filter(Boolean).join(", ");

  function applyLocation() {
    document.querySelectorAll("[data-current-location]").forEach(function (element) {
      var format = element.getAttribute("data-current-location");
      var value = format === "city" ? city : format === "city-state" ? cityState : format === "short" ? short : full;
      element.textContent = value;
    });

    // Keep the homepage description aligned with the configured profile location.
    var description = document.querySelector('meta[name="description"]');
    if (description) {
      description.content = description.content.replace(/in (?:Bengaluru|Hyderabad|Kochi)(?:, [A-Za-z ]+)?(?=\.|$)/i, "in " + full);
    }

    // Update the structured Person address when present.
    var schema = document.querySelector('script[type="application/ld+json"]');
    if (schema) {
      try {
        var data = JSON.parse(schema.textContent);
        if (data && data.address && typeof data.address === "object") {
          data.address.addressLocality = city;
          if (state) data.address.addressRegion = state;
          else delete data.address.addressRegion;
          data.address.addressCountry = country;
          schema.textContent = JSON.stringify(data);
        }
      } catch (error) {
        console.warn("Portfolio location: structured data could not be updated.", error);
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyLocation, { once: true });
  } else {
    applyLocation();
  }
})();
