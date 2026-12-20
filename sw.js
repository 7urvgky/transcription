"use strict";

// 같은 호스트의 다른 프로젝트와 캐시를 분리한다.
const root = self.registration.scope;
const prefix = "transcription:" + root + ":";
// 오프라인 파일 구성이 바뀌면 이 번호를 올린다.
const cacheName = prefix + "0.122009-1";
const url = path => new URL(path, root).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const load = async path => {
      const response = await fetch(url(path), { cache: "reload" });
      if (!response.ok) throw new Error(path);
      await cache.put(url(path), response.clone());
      return response.text();
    };
    const [html, css] = await Promise.all([load("index.html"), load("fonts.css")]);
    // 실제 페이지에서 참조한 파일만 저장한다. 원문과 학생 정보는 캐시하지 않는다.
    const assets = new Set(["manifest.webmanifest", "icons/pen-icon-192.png",
      "icons/pen-icon-512.png", "icons/pen-maskable-512.png"]);
    for (const [, path] of html.matchAll(/(?:src|href)="((?:js\/|icons\/|[\w-]+\.css)[^"]*)"/g)) {
      if (!path.startsWith("fonts.css")) assets.add(path);
    }
    const files = [...assets];
    for (let i = 0; i < files.length; i += 4) {
      await Promise.all(files.slice(i, i + 4).map(async path => {
        const response = await fetch(url(path), { cache: "reload" });
        if (!response.ok) throw new Error(path);
        await cache.put(url(path.split("?")[0]), response);
      }));
    }
    const fonts = Array.from(css.matchAll(/url\("([^"]+)"\)/g), match => url(match[1]));
    for (let i = 0; i < fonts.length; i += 3) {
      await cache.addAll(fonts.slice(i, i + 3));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(root)) return;
  const path = request.url.slice(root.length).split("?")[0];
  const home = path === "" || path === "index.html";
  if (!home && !/^(?:js\/[\w-]+\.js|[\w-]+\.css|manifest\.webmanifest|icons\/[^/]+|webfonts\/[^/]+\.woff2)$/.test(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key = url(home ? "index.html" : path);
    const saved = await cache.match(key);
    if (saved && path.startsWith("webfonts/")) return saved;
    try {
      const response = await fetch(request);
      if (!response.ok) return saved || response;
      if (response.status === 200 && !response.redirected) {
        await cache.put(key, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      if (saved) return saved;
      throw error;
    }
  })());
});
