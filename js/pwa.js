"use strict";

// 설치 UI는 브라우저에 맡기고 오프라인 지원만 등록한다.
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(error => {
    console.warn("오프라인 사용 준비에 실패했습니다.", error);
  });
}
