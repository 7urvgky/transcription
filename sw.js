"use strict";

// 같은 호스트의 다른 프로젝트와 캐시를 분리한다.
const root = self.registration.scope;
const prefix = "transcription:" + root + ":";
// 오프라인 파일 구성이 바뀌면 이 번호를 올린다.
const version = "0.122021";
// 같은 공개 버전에서 캐시 구조를 바꿀 때도 기존 저장소를 건드리지 않는다.
const cacheName = prefix + version + "-bundle7";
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
    if (!html.includes("<!-- Version: " + version + " -->")) throw new Error("배포 버전 불일치");
    // 실제 페이지에서 참조한 파일만 저장한다. 원문과 학생 정보는 캐시하지 않는다.
    const assets = new Set(["manifest.webmanifest", "icons/paper-pencil-192.png?v=0.122021",
      "icons/paper-pencil-512.png?v=0.122021", "icons/paper-pencil-maskable-512.png?v=0.122021"]);
    for (const [, path] of html.matchAll(/(?:src|href)="((?:js\/|icons\/|[\w-]+\.css)[^"]*)"/g)) {
      if (path.startsWith("js/") && !path.endsWith("?v=" + version)) throw new Error(path);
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
    // 기존 탭이 닫힐 때까지 새 버전의 활성화를 기다린다.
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
    // 실행 중인 버전의 파일을 개별 네트워크 응답으로 덮어쓰지 않는다.
    const saved = await cache.match(key);
    // 로컬 개발에서는 새로고침 시 수정한 설정과 코드를 바로 확인한다.
    if (["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname) &&
        !path.startsWith("webfonts/")) {
      try {
        const live = await fetch(request);
        if (live.ok) return live;
      } catch { /* 오프라인이면 설치를 마친 버전을 사용한다. */ }
    }
    return saved || fetch(request);
  })());
});
