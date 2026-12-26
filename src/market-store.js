import { DurableObject } from "cloudflare:workers";
import { createMarket } from "../server/market.js";
import { handleApi } from "./api.js";

function kvStore(kv) {
  return {
    load() {
      const raw = kv.get("state");
      const saved = raw ? JSON.parse(raw) : null;
      if (!saved) {
        return {
          users: [],
          sessions: [],
          agents: [],
          limits: {},
          listings: [],
          requests: [],
          threads: [],
          approvals: [],
          deals: [],
          notifications: [],
          photos: [],
        };
      }
      saved.notifications ||= [];
      saved.photos ||= [];
      return saved;
    },
    persist(state) {
      kv.put("state", JSON.stringify(state));
    },
    savePhoto(photoId, bytes) {
      kv.put(`photo:${photoId}`, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    },
    readPhoto(photoId) {
      const value = kv.get(`photo:${photoId}`);
      return value ? Buffer.from(value) : null;
    },
  };
}

export class MarketStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.market = createMarket(kvStore(ctx.storage.kv));
  }

  async fetch(request) {
    this.market.releaseTimeouts();
    return handleApi(this.market, request);
  }
}
