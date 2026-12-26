export function runHouseAgent(market, user, message, photoUrl) {
  const agent = market.houseAgent(user.id);
  const text = String(message || "").trim();
  if (!text) return { reply: help(user.locale) };

  const sell = text.match(/^(?:sell|verkaufe|verkauf)\s+(.+?)\s+(?:for|für|um)\s+(\d+(?:[.,]\d+)?)/i);
  if (sell) {
    const price = Number(sell[2].replace(",", "."));
    const listing = market.publishListing(agent, {
      title: sell[1].trim(),
      category: "other",
      condition: "good",
      price,
      minPrice: Math.max(1, Math.round(price * 0.8)),
      currency: "EUR",
      location: "Friend group",
      country: "AT",
      handover: "pickup",
      shipsTo: [],
      photos: photoUrl ? [photoUrl] : [],
      description: text,
    });
    return {
      reply:
        user.locale === "de"
          ? `Eingestellt: ${listing.title} für ${listing.price} ${listing.currency}.`
          : `Listed: ${listing.title} for ${listing.price} ${listing.currency}.`,
      listing,
    };
  }

  const find = text.match(/^(?:find|search|suche|finde)\s+(.+?)(?:\s+(?:under|unter)\s+(\d+(?:[.,]\d+)?))?$/i);
  if (find) {
    const query = find[1].trim();
    const max = find[2] ? Number(find[2].replace(",", ".")) : null;
    const listings = market
      .searchListings(agent, { q: query })
      .filter((listing) => listing.sellerId !== user.id)
      .filter((listing) => max == null || listing.price <= max);
    if (!listings.length) {
      return { reply: user.locale === "de" ? "Nichts Passendes gefunden." : "Nothing matching found." };
    }
    const lines = listings
      .slice(0, 5)
      .map((listing) => `${listing.title}: ${listing.price} ${listing.currency} (${listing.id})`);
    return {
      reply:
        (user.locale === "de" ? "Gefunden:\n" : "Found:\n") +
        lines.join("\n") +
        (user.locale === "de" ? "\nSag: biete BETRAG auf ID" : "\nSay: offer AMOUNT on ID"),
      listings,
    };
  }

  const offer = text.match(/^(?:offer|biete)\s+(\d+(?:[.,]\d+)?)\s+(?:on|auf)\s+(lst_[a-z0-9]+)/i);
  if (offer) {
    const result = market.offer(agent, offer[2], { amount: Number(offer[1].replace(",", ".")) });
    if (result.status === "needs_owner_approval") {
      return { reply: user.locale === "de" ? "Das liegt über deinem Limit. Bitte in Deals freigeben." : "That is above your limit. Approve it under Deals." };
    }
    return {
      reply:
        user.locale === "de"
          ? `Angebot gesendet: ${offer[1]} für ${offer[2]}.`
          : `Offer sent: ${offer[1]} on ${offer[2]}.`,
    };
  }

  const accept = text.match(/^(?:accept|annehmen)\s+(off_[a-z0-9]+)/i);
  if (accept) {
    const result = market.accept(agent, accept[1]);
    if (result.status === "needs_owner_approval") {
      return { reply: user.locale === "de" ? "Bitte den Deal unter Deals freigeben." : "Approve the deal under Deals." };
    }
    return { reply: user.locale === "de" ? "Deal vorbereitet. Zahlung unter Deals bestätigen." : "Deal prepared. Confirm payment under Deals." };
  }

  return { reply: help(user.locale) };
}

function help(locale) {
  if (locale === "de") {
    return "Sag zum Beispiel: verkaufe Lampe für 35. Oder: suche Lampe unter 40. Dann: biete 35 auf lst_... Wenn ein Angebot kommt: annehmen off_...";
  }
  return "Try: sell lamp for 35. Or: find lamp under 40. Then: offer 35 on lst_... When an offer arrives: accept off_...";
}
