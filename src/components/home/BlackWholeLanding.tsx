// @ts-nocheck
"use client";

import { useEffect, useRef } from "react";

/**
 * Black Whole landing: the sky opens on load, the headline lands line by line,
 * then a scroll story folds the hero into a header and plays the agent demo.
 * Scrolls inside its own box; the 1440x1036 design scales to fit.
 */
export interface BlackWholeLandingProps {
  className?: string;
}

const W = 1440;
const H = 1036;
const STORY = 2600; // scroll distance of the story in design px

const CSS =
  "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,400..500&display=swap');\n.fld{--ink:#141414;--btn:#1e1e1e;--olive:#8fa17f;--olive-d:#627e4a;--green:#7d8954;--red:#9b4a4a;--blue:#91ace9;--blue-bg:#e7f0fc;--claude:#d97757}\n.fld *{box-sizing:border-box;margin:0;padding:0}\n.fld::-webkit-scrollbar{display:none}\n.fld-body{width:1440px;font-family:Inter,system-ui,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased;letter-spacing:-.01em;background:#fdfdfd}\n.fld .stage{position:sticky;top:0;width:1440px;height:1036px;overflow:hidden}\n.fld svg.i{width:1em;height:1em;fill:currentColor;display:block}\n.fld .serif{font-family:Newsreader,'Times New Roman',serif;font-variation-settings:'opsz' 72;font-weight:450;letter-spacing:-.05em}\n.fld .sky{position:absolute;left:-2px;top:0;width:1412px;height:1001px;background:url(https://cdn.21st.dev/assets/mirror/11/11c45a6d4420c8c16a29142d3752c02cb4036f56744dcbbbd028bbae1dbed0b1.jpg) no-repeat 0 0/1412px 1001px;pointer-events:none}\n.fld .nav{position:absolute;inset:0 0 auto 0;height:110px;z-index:5}\n.fld .logo{position:absolute;left:44px;top:39px;display:flex;align-items:center;gap:10px;color:#121212;text-decoration:none}\n.fld .logo .brand-wordmark{width:124px;height:auto;display:block}\n.fld .logo .wm{display:flex;align-items:baseline;gap:1px}\n.fld .logo .wm svg{height:19px;width:44.2px;display:block;fill:#121212;transform:translateY(1px)}\n.fld .logo .wm span{font-size:20px;font-weight:500;letter-spacing:-.04em;color:#121212;line-height:1}\n.fld .pill{position:absolute;left:575px;top:26px;height:56px;padding:4px;display:flex;gap:5px;background:#fff;border-radius:13px;box-shadow:0 1px 2px rgba(20,30,40,.06)}\n.fld .pb{width:46px;height:48px;border-radius:10px;display:grid;place-items:center;font-size:14px;color:#151515;cursor:pointer;transition:background .2s}\n.fld .pb:hover{background:#f3f3ef}\n.fld .pb.on{background:#1b1b1b;color:#fff;font-size:18px}\n.fld .pb.soft{background:#f6f6f1}\n.fld .wl{position:absolute;left:1243px;top:30px;width:125px;height:48px;border-radius:7px;background:#fff;display:grid;place-items:center;font-size:12.5px;color:#151515;box-shadow:0 1px 2px rgba(20,30,40,.05);cursor:pointer;text-decoration:none}\n.fld .msg{position:absolute;background:#f4f4f4;border-radius:9px;padding:9px 11px}\n.fld .msg .t{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:600}\n.fld .msg .t span{font-weight:400;color:#bdbdbd;font-size:8px}\n.fld .msg .t svg{margin-left:auto;width:11px;height:11px;color:#9aa3b5}\n.fld .msg p{font-size:10px;margin-top:5px;color:#262626}\n.fld .msg p b{font-weight:500;color:#3b55f0}\n.fld .lookup{position:absolute;display:flex;align-items:center;gap:4px;height:19px;padding:0 7px;border-radius:9px;background:#fbfdfb;color:#7f9a57;font-size:8.5px;box-shadow:0 0 0 1px #f0f3ec;white-space:nowrap}\n.fld .lookup svg{width:9px;height:9px;color:#b9c9a6}\n.fld .found{position:absolute;font-size:10px;color:#4a4a4a;background:#fff;border-radius:9px;padding:9px 11px;line-height:1.35}\n.fld .found p{overflow:hidden}\n.fld .found p+p{margin-top:12px}\n.fld-body{height:3636px}\n.fld .hero{position:absolute;left:16px;top:16px;width:1408px;height:1000px;border-radius:38px;overflow:hidden;background:#a7cbe0;z-index:2}\n.fld .scene{position:absolute;left:0;top:0;width:1408px;height:1000px;transform-origin:50% 100%}\n.fld .grass{position:absolute;left:-2px;top:600px;width:1412px;height:401px;background:url(https://cdn.21st.dev/assets/mirror/f0/f0a14beb1df62be62358a7bbc2d92f0f96c1d00acf14fe52683dcebd3fd3e7d0.png) no-repeat 0 0/1412px 401px;z-index:3;pointer-events:none}\n.fld .badge{position:absolute;left:0;right:0;margin:0 auto;width:max-content;top:177px;height:29px;padding:0 9px;display:flex;align-items:center;gap:6px;background:#fff;border-radius:4px;font-size:10.5px;color:#161616;white-space:nowrap;z-index:4}\n.fld .badge .mk{width:14px;height:14px;background:var(--claude);color:#fff;display:grid;place-items:center;border-radius:2px;font-size:10px}\n.fld .mono{font-family:'JetBrains Mono',monospace;font-size:10px;color:#3d4450;letter-spacing:0}\n.fld .h1{position:absolute;left:0;right:0;top:239px;text-align:center;font-size:74px;line-height:78px;color:#111;z-index:4}\n.fld .h1 span,.fld .h2 span{display:block}\n.fld .cta{position:absolute;left:0;right:0;margin:0 auto;top:496px;width:158px;height:58px;border-radius:9px;background:var(--btn);color:#fff;display:grid;place-items:center;font-size:14px;z-index:4;cursor:pointer;text-decoration:none}\n.fld .h2{position:absolute;left:0;right:0;top:198px;text-align:center;font-size:50px;line-height:51px;color:#121212;z-index:4;opacity:0}\n.fld .crm{position:absolute;left:358px;top:629px;width:686px;height:380px;border-radius:27px;background:rgba(244,245,245,.97);z-index:2;box-shadow:0 20px 50px -30px rgba(30,50,70,.35)}\n.fld .who{position:absolute;left:27px;top:26px;height:40px;border-radius:22px;background:#fff;display:flex;align-items:center;gap:8px;padding:0 16px 0 7px}\n.fld .who svg{width:25px;height:25px;border-radius:7px}\n.fld .who b{display:block;font-size:9.5px;font-weight:600;letter-spacing:-.01em;line-height:1.15}\n.fld .who small{display:block;font-size:8.5px;color:#9a9a9a;line-height:1.15}\n.fld .board{position:absolute;right:42px;top:40px;display:flex;align-items:center;gap:7px;font-size:25px;letter-spacing:-.03em}\n.fld .board em{font-style:normal;color:#b9b9b9}\n.fld .board svg{width:11px;height:11px}\n.fld .sc{position:absolute;background:#fdfdfd;border-radius:12px}\n.fld .s1{left:27px;top:98px;width:235px;height:97px}\n.fld .s2{left:27px;top:199px;width:235px;height:140px}\n.fld .sc .lb{position:absolute;left:11px;top:11px;font-size:12px;color:#b8b8b8}\n.fld .sc .ct{position:absolute;right:11px;top:11px;font-size:12px;color:#a8a8a8}\n.fld .num{position:absolute;top:46px;font-size:31px;line-height:1;letter-spacing:-.04em}\n.fld .num small{display:block;font-size:8.5px;letter-spacing:0;margin-top:3px}\n.fld .n1{left:11px;color:var(--green)}\n.fld .n2{left:88px;color:#141414}\n.fld .n3{left:166px;color:var(--red)}\n.fld .big{position:absolute;left:11px;top:48px;font-size:31px;color:var(--green);letter-spacing:-.04em}\n.fld .avs{position:absolute;left:276px;top:98px;width:57px;height:240px;background:#fdfdfd;border-radius:12px}\n.fld .avs i{position:absolute;left:16px;width:25px;height:25px;border-radius:50%;background:#262626 center/cover;display:grid;place-items:center;font-size:12px;color:#fff}\n.fld .chat{position:absolute;left:344px;top:98px;width:299px;height:240px;background:#fdfdfd;border-radius:12px}\n.fld .cur{position:absolute;left:0;top:0;z-index:6;pointer-events:none;opacity:0}\n.fld .cur svg{width:16px;height:16px;display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.18))}\n.fld .cur span{position:absolute;left:13px;top:13px;height:19px;padding:0 7px;border-radius:6px;background:var(--claude);color:#fff;font-size:9.5px;font-weight:500;display:flex;align-items:center;white-space:nowrap}\n.fld .hint{position:absolute;left:0;right:0;margin:0 auto;top:930px;width:22px;height:34px;border:2px solid rgba(255,255,255,.9);border-radius:12px;z-index:5;opacity:0}\n.fld .hint i{position:absolute;left:50%;top:7px;width:3px;height:7px;margin-left:-1.5px;border-radius:2px;background:#fff;animation:wheel 1.6s cubic-bezier(.5,0,.3,1) infinite}\n@keyframes wheel{0%{transform:translateY(0);opacity:0}25%{opacity:1}70%{transform:translateY(9px);opacity:0}100%{opacity:0}}\n.fld.still .hint i{animation:none;opacity:1}\n.fld .panel{position:absolute;left:16px;top:415px;width:697px;height:601px;border-radius:34px;background:#fafafa;z-index:1;opacity:0}\n.fld .tabs{position:absolute;left:0;right:0;top:0;height:92px;border-bottom:1.5px solid #ececec}\n.fld .tab{position:absolute;top:36px;cursor:pointer}\n.fld .tab b{display:block;font-size:12px;font-weight:400;color:#1a1a1a;transition:color .25s}\n.fld .tab small{display:block;margin-top:6px;font-size:10.5px;color:#8d8d8d}\n.fld .tab.off b{color:#9c9c9c}\n.fld .bar{position:absolute;bottom:-1.5px;height:1.5px;overflow:hidden}\n.fld .bar i{position:absolute;inset:0 auto 0 0;width:0;background:var(--olive-d)}\n.fld .copy{position:absolute;left:33px;top:350px}\n.fld .copy h3{position:relative;top:9px;font-size:50px;line-height:1;color:#111}\n.fld .copy p{margin-top:32px;font-size:14px;line-height:18px;color:#3c3c3c;letter-spacing:-.005em}\n.fld .copy a{position:absolute;left:0;top:158px;height:58px;padding:0 30px;border-radius:9px;background:var(--btn);color:#fff;display:grid;place-items:center;font-size:14px;white-space:nowrap;cursor:pointer}\n.fld .pic{position:absolute;left:727px;top:415px;width:697px;height:601px;border-radius:38px;overflow:hidden;z-index:1;background:#b8d4e2;opacity:0}\n.fld .rock,.fld .rockfg{position:absolute;left:0;width:698px;background-repeat:no-repeat;transform-origin:50% 100%}\n.fld .rock{top:0;height:601px;background-image:url(https://cdn.21st.dev/assets/mirror/eb/ebbd2f311e36e48571c9f30f9933d22ba17cca7a3b5f6d3c1a4b52462fc58ccb.jpg);background-size:698px 601px}\n.fld .rockfg{top:300px;height:301px;background-image:url(https://cdn.21st.dev/assets/mirror/92/92138436e33b5d007103fb5d96f1c0d53a7634b625d8ca85f5f52bc48a7afe7c.png);background-size:698px 301px;z-index:3;pointer-events:none}\n.fld .glass{position:absolute;left:187px;top:85px;width:351px;height:345px;border-radius:24px;background:rgba(246,248,248,.82);backdrop-filter:blur(14px);z-index:2;box-shadow:0 20px 50px -30px rgba(30,50,70,.35)}\n.fld .ch{position:absolute;left:20px;top:23px;height:41px;padding:0 7px;display:flex;align-items:center;gap:8px;background:#f9f9f9;border-radius:9px;box-shadow:0 0 0 1px #f1f1f1}\n.fld .ch span{width:26px;height:26px;border-radius:6px;display:grid;place-items:center;font-size:11px;color:#161616}\n.fld .ch span.on{background:#1b1b1b;color:#fff}\n.fld .gav{position:absolute;left:22px;top:89px;width:31px;height:31px;border-radius:50%;background:#ddd center/cover;box-shadow:0 0 0 2px #fff}\n.fld .gav::after{content:\"\";position:absolute;right:-1px;top:1px;width:7px;height:7px;border-radius:50%;background:#7cc36a;box-shadow:0 0 0 1.5px #fff}\n.fld .ints{position:absolute;left:140px;top:92px;width:416px;display:grid;grid-template-columns:1fr 1fr;gap:6px;z-index:2}\n.fld .int{height:68px;border-radius:5px;background:rgba(255,255,255,.93);display:flex;align-items:center;gap:12px;padding:0 13px;box-shadow:0 1px 2px rgba(30,50,80,.05)}\n.fld .int .ic{width:40px;height:40px;border-radius:8px;background:var(--blue-bg);color:var(--blue);display:grid;place-items:center;font-size:19px}\n.fld .int b{display:block;font-size:13.5px;font-weight:500;letter-spacing:-.02em}\n.fld .int small{display:block;font-size:12.5px;color:#a4a4a4;margin-top:2px}\n.fld .wire{position:absolute;left:347px;top:316px;width:1px;height:35px;background:linear-gradient(#c9d6ef,#e9d6c9);z-index:2;transform-origin:50% 0}\n.fld .ai{position:absolute;left:261px;top:351px;width:171px;height:53px;border-radius:11px;padding:2px;background:linear-gradient(90deg,#b9cdf5,#f3cdb4);z-index:2}\n.fld .ai div{height:100%;border-radius:9px;background:#fff;display:flex;align-items:center;justify-content:center;gap:16px}\n.fld .ai span{width:34px;height:34px;display:grid;place-items:center;font-size:21px;color:#151515}\n.fld .ai span.cl{color:var(--claude)}\n.fld{position:relative;width:100%;height:100vh;overflow-x:hidden;overflow-y:auto;scrollbar-width:none;background:#fdfdfd}\n.fld-body{margin:0 auto;position:relative}\n.fld .stage{top:var(--st,0px)}";

const MARKUP =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><symbol id="grid" viewBox="0 0 24 24"><path fill="currentColor" d="M9.324 13.026c.984.16 1.637 1.005 1.676 1.974v4c-.017.43-.129.83-.386 1.181c-.385.526-.973.793-1.614.819H5c-.43-.017-.83-.129-1.181-.386c-.526-.385-.793-.973-.819-1.614v-4c.046-1.146.854-1.954 2-2h4Zm10 0c.984.16 1.637 1.005 1.676 1.974v4c-.017.43-.129.83-.386 1.181c-.385.526-.973.793-1.614.819h-4c-.43-.017-.83-.129-1.181-.386c-.526-.385-.793-.973-.819-1.614v-4c.046-1.146.854-1.954 2-2h4Zm-10-10C10.308 3.186 10.961 4.031 11 5v4c-.017.43-.129.83-.386 1.181c-.385.526-.973.793-1.614.819H5c-.43-.017-.83-.129-1.181-.386C3.293 10.229 3.026 9.641 3 9V5c.046-1.146.854-1.954 2-2h4Zm10 0C20.308 3.186 20.961 4.031 21 5v4c-.017.43-.129.83-.386 1.181c-.385.526-.973.793-1.614.819h-4c-.43-.017-.83-.129-1.181-.386c-.526-.385-.793-.973-.819-1.614V5c.046-1.146.854-1.954 2-2h4Z"/></symbol><symbol id="user" viewBox="0 0 24 24"><path fill="currentColor" d="M12.79 13.025a12.3 12.3 0 0 1 3.606.779c1.904.726 4.977 2.658 4.571 5.104c-.131.79-.664 1.414-1.326 1.83c-.949.597-2.11.836-3.2.997c-1.156.171-2.327.232-3.494.256c-1.793.036-3.611.007-5.388-.256c-1.381-.204-3.192-.585-4.079-1.787c-1.005-1.362-.278-2.97.769-4.046c2.098-2.155 5.616-3.062 8.541-2.877m-.279-10.999a5 5 0 0 1 2.669 1.116a5 5 0 0 1 1.595 2.371c1.06 3.412-1.737 6.821-5.286 6.461a5 5 0 0 1-2.669-1.116a5 5 0 0 1-1.595-2.371c-1.06-3.412 1.737-6.821 5.286-6.461"/></symbol><symbol id="chat" viewBox="0 0 24 24"><path fill="currentColor" d="M13.209 3.026a9.5 9.5 0 0 1 4.464 1.505c6.242 4.059 5.583 13.444-1.168 16.586c-1.264.588-2.616.857-4.005.883H6a3.2 3.2 0 0 1-1.168-.236C3.705 21.288 3.04 20.201 3 19v-6.5c.017-.933.132-1.848.402-2.744c1.279-4.249 5.386-7.056 9.807-6.73M10 14c-.923.053-1.385 1.171-.625 1.78c.184.149.392.207.625.22h2c.383-.022.725-.206.898-.56a1 1 0 0 0 0-.88c-.173-.354-.515-.538-.898-.56Zm0-4c-1.205.069-1.363 1.709-.229 1.974L10 12h5c.46-.026.865-.305.974-.771c.15-.645-.344-1.193-.974-1.229Z"/></symbol><symbol id="dl" viewBox="0 0 24 24"><path fill="currentColor" d="M5.006 19.994h13.988l.006-.051V16l.034-.259a1.01 1.01 0 0 1 1.466-.607c.322.186.476.506.5.866v4c-.027.721-.385 1.384-1.024 1.742A2.1 2.1 0 0 1 19 22H5a2.3 2.3 0 0 1-.566-.085C3.575 21.662 3.032 20.878 3 20v-4c.03-.451.288-.844.741-.966c.656-.176 1.217.327 1.259.966v3.943ZM11 13.243V3c.036-.543.428-1 1-1s.964.457 1 1v10.243l2.535-2.536l.208-.159a1.01 1.01 0 0 1 1.466.607c.096.36-.021.695-.259.966l-4.243 4.243c-.204.179-.429.293-.707.293s-.503-.114-.707-.293L7.05 12.121c-.238-.271-.355-.606-.259-.966a1.01 1.01 0 0 1 1.466-.607l.207.159Z"/></symbol><symbol id="loader" viewBox="0 0 24 24"><defs><linearGradient id="SVGf3T1bePZ" x1="12" x2="12" y1="21" y2="3" gradientUnits="userSpaceOnUse"><stop offset=".05" stop-color="currentColor" stop-opacity=".55"/><stop offset=".3" stop-color="currentColor" stop-opacity=".85"/><stop offset="1" stop-color="currentColor"/></linearGradient><linearGradient id="SVGoaA2CiVK" x1="13" x2="13" y1="21" y2="3" gradientUnits="userSpaceOnUse"><stop offset=".05" stop-color="currentColor" stop-opacity=".55"/><stop offset=".45" stop-color="currentColor" stop-opacity=".15"/><stop offset=".823" stop-color="currentColor" stop-opacity=".05"/></linearGradient></defs><path fill="url(#SVGf3T1bePZ)" d="M2 12c0 5.523 4.477 10 10 10v-2a8 8 0 1 1 0-16a1 1 0 1 0 0-2q-.563 0-1.11.06C5.889 2.615 2 6.853 2 12"/><path fill="url(#SVGoaA2CiVK)" d="M20 12a8 8 0 0 1-8 8v2c5.523 0 10-4.477 10-10a9.97 9.970 0 0 0-2.778-6.917a1 1 0 0 0-1.444 1.384A7.97 7.97 0 0 1 20 12"/></symbol><symbol id="globe" viewBox="0 0 24 24"><path fill="currentColor" d="M18.809 19.325a10.07 10.07 0 0 1-9.827 2.212c-3.578-1.131-6.289-4.283-6.864-7.992a10.1 10.1 0 0 1 .597-5.266a10.04 10.04 0 0 1 6.267-5.816a10.1 10.1 0 0 1 4.563-.345a10 10 0 0 1 3.503 1.247c5.773 3.381 6.663 11.402 1.761 15.96m-8.888-5.379c-2.261-.276-4.022-.919-5.911-2.199c-.173 4.506 3.632 8.42 8.171 8.245c-1.35-1.901-1.971-3.746-2.26-6.046m10.062-2.359c-2.535 1.425-5.163 2.123-8.043 2.384c.257 2.054 1.051 4.142 2.522 5.641c.548-.196 1.071-.409 1.575-.704c2.613-1.53 4.062-4.318 3.946-7.321m-8.089.38c2.065-.187 4.066-.672 5.958-1.536a14 14 0 0 0 1.745-.933c-.891-2.488-2.571-4.191-5.063-5.084c-1.287 1.736-1.982 3.868-2.404 5.966a12 12 0 0 0-.236 1.587M4.396 9.516a10.36 10.36 0 0 0 5.496 2.412c.064-.946.245-1.879.465-2.8c.426-1.786 1.055-3.55 2.034-5.112c-2.992-.115-5.776 1.348-7.299 3.947c-.291.497-.503 1.013-.696 1.553"/></symbol><symbol id="mcp" viewBox="0 0 24 24"><path fill="currentColor" d="M11.471 4.149c.691.161 1.169.652 1.422 1.299l.806 2.361c.162.434.365.834.655 1.198c.378.474.863.86 1.41 1.12l.427.174l2.361.806c.254.099.413.17.626.341c.862.692.967 2.045.24 2.873c-.239.273-.532.441-.866.572c-1.322.515-2.851.718-3.896 1.763a4 4 0 0 0-.783 1.108l-.174.428l-.806 2.36c-.341.875-1.092 1.421-2.051 1.348c-.825-.063-1.441-.595-1.735-1.348l-.806-2.36a4.3 4.3 0 0 0-.655-1.199a4 4 0 0 0-1.41-1.12l-.428-.174l-2.36-.806c-.254-.099-.413-.17-.626-.341c-.862-.692-.968-2.045-.24-2.873c.239-.273.532-.441.866-.572c1.322-.514 2.851-.718 3.896-1.763c.322-.321.588-.698.783-1.108l.174-.427l.806-2.361c.252-.647.731-1.138 1.421-1.299c.309-.073.635-.073.943 0m8.826-.446l1.026.351c.328.131.58.383.655.737a1.005 1.005 0 0 1-.464 1.067l-.191.088l-1.026.351l-.351 1.026l-.088.191c-.141.236-.38.407-.649.464a1 1 0 0 1-.614-.064c-.263-.116-.436-.328-.541-.591l-.351-1.026l-1.026-.351l-.191-.088a1 1 0 0 1-.464-.649a1 1 0 0 1 .064-.614c.116-.263.328-.436.591-.541l1.026-.351l.351-1.026c.131-.328.383-.58.737-.655q.209-.044.418 0c.269.057.508.228.649.464l.088.191Z"/></symbol><symbol id="instagram" viewBox="0 0 24 24"><path fill="currentColor" d="M7.03.084c-1.277.06-2.149.264-2.91.563a5.9 5.9 0 0 0-2.124 1.388a5.9 5.9 0 0 0-1.38 2.127C.321 4.926.12 5.8.064 7.076s-.069 1.688-.063 4.947s.021 3.667.083 4.947c.061 1.277.264 2.149.563 2.911c.308.789.72 1.457 1.388 2.123a5.9 5.9 0 0 0 2.129 1.38c.763.295 1.636.496 2.913.552c1.278.056 1.689.069 4.947.063s3.668-.021 4.947-.082c1.28-.06 2.147-.265 2.91-.563a5.9 5.9 0 0 0 2.123-1.388a5.9 5.9 0 0 0 1.38-2.129c.295-.763.496-1.636.551-2.912c.056-1.28.07-1.69.063-4.948c-.006-3.258-.02-3.667-.081-4.947c-.06-1.28-.264-2.148-.564-2.911a5.9 5.9 0 0 0-1.387-2.123a5.9 5.9 0 0 0-2.128-1.38c-.764-.294-1.636-.496-2.914-.55C15.647.009 15.236-.006 11.977 0S8.31.021 7.03.084m.14 21.693c-1.17-.05-1.805-.245-2.228-.408a3.7 3.7 0 0 1-1.382-.895a3.7 3.7 0 0 1-.9-1.378c-.165-.423-.363-1.058-.417-2.228c-.06-1.264-.072-1.644-.08-4.848c-.006-3.204.006-3.583.061-4.848c.05-1.169.246-1.805.408-2.228c.216-.561.477-.96.895-1.382a3.7 3.7 0 0 1 1.379-.9c.423-.165 1.057-.361 2.227-.417c1.265-.06 1.644-.072 4.848-.08c3.203-.006 3.583.006 4.85.062c1.168.05 1.804.244 2.227.408c.56.216.96.475 1.382.895s.681.817.9 1.378c.165.422.362 1.056.417 2.227c.06 1.265.074 1.645.08 4.848c.005 3.203-.006 3.583-.061 4.848c-.051 1.17-.245 1.805-.408 2.23c-.216.56-.477.96-.896 1.38a3.7 3.7 0 0 1-1.378.9c-.422.165-1.058.362-2.226.418c-1.266.06-1.645.072-4.85.079s-3.582-.006-4.848-.06m9.783-16.192a1.44 1.44 0 1 0 1.437-1.442a1.44 1.44 0 0 0-1.437 1.442M5.839 12.012a6.161 6.161 0 1 0 12.323-.024a6.162 6.162 0 0 0-12.323.024M8 12.008A4 4 0 1 1 12.008 16A4 4 0 0 1 8 12.008"/></symbol><symbol id="threads" viewBox="0 0 24 24"><path fill="currentColor" d="M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586c-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543c1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735c.798.361 1.348 1.204 1.348 2.47c0 3.387-3.907 5.232-7.22 5.232c-4.885 0-8.077-3.207-8.077-8.424c0-6.392 4.223-10.487 9.9-10.487c3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0C6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066c4.878 0 9.809-2.846 9.809-7.716c0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453c0-1.483 1.822-1.934 3.606-1.934c.678 0 1.34.045 1.927.173c-.422 1.927-1.671 3.215-3.508 3.214Z"/></symbol><symbol id="x" viewBox="0 0 24 24"><path fill="currentColor" d="M14.234 10.162L22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299l-.929-1.329L3.076 1.56h3.182l5.965 8.532l.929 1.329l7.754 11.09h-3.182z"/></symbol><symbol id="slack" viewBox="0 0 24 24"><path fill="currentColor" d="M5.042 15.165a2.53 2.53 0 0 1-2.52 2.523A2.53 2.53 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52a2.527 2.527 0 0 1 2.521 2.52v6.313A2.53 2.53 0 0 1 8.834 24a2.53 2.53 0 0 1-2.521-2.522zM8.834 5.042a2.53 2.53 0 0 1-2.521-2.52A2.53 2.53 0 0 1 8.834 0a2.53 2.53 0 0 1 2.521 2.522v2.52zm0 1.271a2.53 2.53 0 0 1 2.521 2.521a2.53 2.53 0 0 1-2.521 2.521H2.522A2.53 2.53 0 0 1 0 8.834a2.53 2.53 0 0 1 2.522-2.521zm10.122 2.521a2.53 2.53 0 0 1 2.522-2.521A2.53 2.53 0 0 1 24 8.834a2.53 2.53 0 0 1-2.522 2.521h-2.522zm-1.268 0a2.53 2.53 0 0 1-2.523 2.521a2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.53 2.53 0 0 1 2.523 2.522zm-2.523 10.122a2.53 2.53 0 0 1 2.523 2.522A2.53 2.53 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522zm0-1.268a2.527 2.527 0 0 1-2.52-2.523a2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.53 2.53 0 0 1-2.522 2.523z"/></symbol><symbol id="github" viewBox="0 0 24 24"><path fill="currentColor" d="M12 .297c-6.63 0-12 5.373-12 12c0 5.303 3.438 9.8 8.205 11.385c.6.113.82-.258.82-.577c0-.285-.01-1.04-.015-2.04c-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729c1.205.084 1.838 1.236 1.838 1.236c1.07 1.835 2.809 1.305 3.495.998c.108-.776.417-1.305.76-1.605c-2.665-.3-5.466-1.332-5.466-5.93c0-1.31.465-2.38 1.235-3.22c-.135-.303-.54-1.523.105-3.176c0 0 1.005-.322 3.3 1.23c.96-.267 1.98-.399 3-.405c1.02.006 2.04.138 3 .405c2.28-1.552 3.285-1.23 3.285-1.23c.645 1.653.24 2.873.12 3.176c.765.84 1.23 1.91 1.23 3.22c0 4.61-2.805 5.625-5.475 5.92c.42.36.81 1.096.81 2.22c0 1.606-.015 2.896-.015 3.286c0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></symbol><symbol id="linear" viewBox="0 0 24 24"><path fill="currentColor" d="M2.886 4.18A11.98 11.98 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556q-.787.496-1.65.866L.951 7.277q.371-.863.866-1.65ZM.322 9.163l14.515 14.515q-1.066.26-2.195.322L0 11.358a12 12 0 0 1 .322-2.195m-.17 4.862l9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"/></symbol><symbol id="gmail" viewBox="0 0 24 24"><path fill="currentColor" d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64L12 9.548l6.545-4.91l1.528-1.145C21.69 2.28 24 3.434 24 5.457"/></symbol><symbol id="plane" viewBox="0 0 24 24"><path fill="currentColor" d="M0 5.358a.854.854 0 0 1 1.235-.767L6.134 7.05v5.768c0 .81.456 1.553 1.179 1.915l4.42 2.218v1.692a.853.853 0 0 1-1.235.766L1.18 14.732A2.14 2.14 0 0 1 0 12.817zm6.134 0a.853.853 0 0 1 1.235-.766l4.898 2.458v5.768c0 .81.457 1.552 1.18 1.915l4.42 2.218v1.692a.853.853 0 0 1-1.235.765l-4.899-2.457v-5.769a2.14 2.14 0 0 0-1.179-1.914L6.134 7.05zm6.133 0a.853.853 0 0 1 1.235-.766l9.319 4.676A2.14 2.14 0 0 1 24 11.182v7.46a.853.853 0 0 1-1.235.766l-4.899-2.457v-5.769a2.14 2.14 0 0 0-1.179-1.914l-4.42-2.218z"/></symbol><symbol id="claude" viewBox="0 0 24 24"><path fill="currentColor" d="m4.714 15.956l4.718-2.648l.079-.23l-.08-.128h-.23l-.79-.048l-2.695-.073l-2.337-.097l-2.265-.122l-.57-.121l-.535-.704l.055-.353l.48-.321l.685.06l1.518.104l2.277.157l1.651.098l2.447.255h.389l.054-.158l-.133-.097l-.103-.098l-2.356-1.596l-2.55-1.688l-1.336-.972l-.722-.491L2 6.223l-.158-1.008l.656-.722l.88.06l.224.061l.893.686l1.906 1.476l2.49 1.833l.364.304l.146-.104l.018-.072l-.164-.274l-1.354-2.446l-1.445-2.49l-.644-1.032l-.17-.619a3 3 0 0 1-.103-.729L6.287.133L6.7 0l.995.134l.42.364l.619 1.415L9.735 4.14l1.555 3.03l.455.898l.243.832l.09.255h.159V9.01l.127-1.706l.237-2.095l.23-2.695l.08-.76l.376-.91l.747-.492l.583.28l.48.685l-.067.444l-.286 1.851l-.558 2.903l-.365 1.942h.213l.243-.242l.983-1.306l1.652-2.064l.728-.82l.85-.904l.547-.431h1.032l.759 1.129l-.34 1.166l-1.063 1.347l-.88 1.142l-1.263 1.7l-.79 1.36l.074.11l.188-.02l2.853-.606l1.542-.28l1.84-.315l.832.388l.09.395l-.327.807l-1.967.486l-2.307.462l-3.436.813l-.043.03l.049.061l1.548.146l.662.036h1.62l3.018.225l.79.522l.473.638l-.08.485l-1.213.62l-1.64-.389l-3.825-.91l-1.31-.329h-.183v.11l1.093 1.068l2.003 1.81l2.508 2.33l.127.578l-.321.455l-.34-.049l-2.204-1.657l-.85-.747l-1.925-1.62h-.127v.17l.443.649l2.343 3.521l.122 1.08l-.17.353l-.607.213l-.668-.122l-1.372-1.924l-1.415-2.168l-1.141-1.943l-.14.08l-.674 7.254l-.316.37l-.728.28l-.607-.461l-.322-.747l.322-1.476l.388-1.924l.316-1.53l.285-1.9l.17-.632l-.012-.042l-.14.018l-1.432 1.967l-2.18 2.945l-1.724 1.845l-.413.164l-.716-.37l.066-.662l.401-.589l2.386-3.036l1.439-1.882l.929-1.086l-.006-.158h-.055L4.138 18.56l-1.13.146l-.485-.456l.06-.746l.231-.243l1.907-1.312Z"/></symbol><symbol id="openai" viewBox="0 0 24 24"><path fill="currentColor" d="M22.282 9.821a6 6 0 0 0-.516-4.91a6.05 6.05 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a6 6 0 0 0-3.998 2.9a6.05 6.05 0 0 0 .743 7.097a5.98 5.98 0 0 0 .51 4.911a6.05 6.05 0 0 0 6.515 2.9A6 6 0 0 0 13.26 24a6.06 6.06 0 0 0 5.772-4.206a6 6 0 0 0 3.997-2.9a6.06 6.06 0 0 0-.747-7.073M13.26 22.43a4.48 4.48 0 0 1-2.876-1.04l.141-.081l4.779-2.758a.8.8 0 0 0 .392-.681v-6.737l2.02 1.168a.07.07 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494M3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085l4.783 2.759a.77.77 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646M2.34 7.896a4.5 4.5 0 0 1 2.366-1.973V11.6a.77.77 0 0 0 .388.677l5.815 3.354l-2.02 1.168a.08.08 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.08.08 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667m2.01-3.023l-.141-.085l-4.774-2.782a.78.78 0 0 0-.785 0L9.409 9.23V6.897a.07.07 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.8.8 0 0 0-.393.681zm1.097-2.365l2.602-1.5l2.607 1.5v2.999l-2.597 1.5l-2.607-1.5Z"/></symbol><symbol id="googlegemini" viewBox="0 0 24 24"><path fill="currentColor" d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68q.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58a12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68q-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96q2.19.93 3.81 2.55t2.55 3.81"/></symbol><symbol id="cursor" viewBox="0 0 24 24"><path fill="currentColor" d="M11.503.131L1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23"/></symbol></defs></svg>\n<div class="stage">\n  <section class="hero" id="hero">\n    <div class="scene" id="scene">\n      <div class="sky"></div>\n      <div class="crm" id="crm">\n        <div class="who"><img src="/brand-icon.svg" width="24" height="24" alt=""><div><b>Black Whole studio</b><small>team space</small></div></div>\n        <div class="board"><em>Page:</em>Landing<svg class="i"><use href="#dl"/></svg></div>\n        <div class="sc s1"><span class="lb">Frames</span><span class="ct">23</span>\n          <div class="num n1">12<small>ready for dev</small></div>\n          <div class="num n2">10<small>in review</small></div>\n          <div class="num n3">1<small>draft</small></div>\n        </div>\n        <div class="sc s2"><span class="lb">Agent edits</span><span class="ct">today</span><div class="big">1 284</div></div>\n        <div class="avs">\n          <i style="top:15px;background-image:url(https://cdn.21st.dev/assets/mirror/d7/d7688bfc40ae67da07b7207e664088272bf37f3040721dbd5aeb7b053a782905.jpg)"></i>\n          <i style="top:53px;background:var(--claude)"><svg class="i"><use href="#claude"/></svg></i>\n          <i style="top:91px;background:#121212;font-size:11px"><svg class="i"><use href="#cursor"/></svg></i>\n          <i style="top:129px;background-image:url(https://cdn.21st.dev/assets/mirror/04/048c808c9e170731ef446bfddeb50783e17163766956cdebbc189c4bef287e7a.jpg)"></i>\n        </div>\n        <div class="chat">\n          <div class="msg" style="left:14px;top:15px;width:268px"><div class="t">Maya <span>#hero-v2</span><svg class="i"><use href="#chat"/></svg></div><p><b>@agent</b> can the hero feel calmer?</p></div>\n          <div class="lookup" style="right:17px;top:72px"><svg class="i" id="spin"><use href="#loader"/></svg>Claude Code editing</div>\n          <div class="found" id="found" style="left:56px;top:100px;width:226px"><p>Done \u2705</p><p>Softer sky, serif headline, one CTA.</p><p>Every save is a version. Restore any of them.</p></div>\n        </div>\n        <div class="cur" id="cur"><svg viewBox="0 0 16 16"><path d="M2 1.5l11.5 6.2-5.2 1.3-2.4 4.9z" fill="#d97757" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg><span>Claude Code</span></div>\n      </div>\n      <div class="grass"></div>\n    </div>\n\n    <nav class="nav" id="nav"><a class="logo" id="logo" href="/" aria-label="Black Whole home"><img class="brand-wordmark" src="/brand-wordmark-dark.svg" alt="Black Whole" width="124" height="29"></a><div class="pill"><span class="pb on"><svg class="i"><use href="#grid"/></svg></span><span class="pb"><svg class="i"><use href="#instagram"/></svg></span><span class="pb"><svg class="i"><use href="#threads"/></svg></span><span class="pb"><svg class="i"><use href="#x"/></svg></span><span class="pb soft"><svg class="i"><use href="#user"/></svg></span></div><a class="wl" href="/auth">Get started</a></nav>\n\n    <div class="badge" id="badge">Works with <span class="mk"><svg class="i"><use href="#claude"/></svg></span><span class="mono">Claude Code</span></div>\n    <h1 class="h1 serif" id="h1"><span>The AI builder</span><span>for people and AI agents.</span><span>Build together, live</span></h1>\n    <a class="cta" id="cta" href="/auth">Start building</a>\n    <div class="hint" id="hint"><i></i></div>\n    <h2 class="h2 serif" id="h2"><span>Your coding agent,</span><span>designing on the canvas.</span></h2>\n  </section>\n\n  <section class="panel" id="panel">\n    <div class="tabs" id="tabs">\n      <div class="tab" id="tab0" style="left:33px"><b>Agents</b><small>Claude Code, Cursor, Codex</small></div>\n      <div class="tab off" id="tab1" style="left:207px"><b>Integrations</b><small>Linear, Slack, GitHub</small></div>\n      <div class="tab off" style="left:376px"><b>Prototype</b><small>Click through</small></div>\n      <div class="tab off" style="left:527px"><b>Export</b><small>PNG, PDF or HTML</small></div>\n      <div class="bar" id="bar0" style="left:0;width:191px"><i></i></div>\n      <div class="bar" id="bar1" style="left:191px;width:172px"><i></i></div>\n      <div class="bar" style="left:363px;width:151px"><i></i></div>\n      <div class="bar" style="left:514px;width:183px"><i></i></div>\n    </div>\n    <div class="copy" id="copyA">\n      <h3 class="serif">Agents</h3>\n      <p>Connect Claude Code, Cursor, Codex or any<br>MCP client with an agent key. It works as you,<br>and you watch every frame appear.</p>\n      <a href="/docs/api-keys">Copy config</a>\n    </div>\n    <div class="copy" id="copyB">\n      <h3 class="serif">Integrations</h3>\n      <p>Turn Linear issues into frames, get Slack<br>pings when your agents finish, and import any<br>live website onto the canvas.</p>\n      <a style="padding:0 36px" href="/docs/connectors">Connect your tools</a>\n    </div>\n  </section>\n\n  <section class="pic" id="pic">\n    <div class="rock" id="rock"></div>\n    <div class="glass" id="glass">\n      <div class="ch"><span class="on"><svg class="i"><use href="#claude"/></svg></span><span><svg class="i"><use href="#cursor"/></svg></span><span><svg class="i"><use href="#openai"/></svg></span><span><svg class="i"><use href="#googlegemini"/></svg></span><span><svg class="i"><use href="#mcp"/></svg></span></div>\n      <span class="gav" style="background-image:url(https://cdn.21st.dev/assets/mirror/93/93a1ee3f10b9da51ac1432f03a0680fa3016b4a2eb6659aef46c25df091ab930.jpg)"></span>\n      <div class="msg" id="gmsg" style="left:58px;top:89px;width:269px;background:#fff"><div class="t">Maya <span>#checkout</span><svg class="i"><use href="#chat"/></svg></div><p><b>@claude</b> a checkout like Airbnb\'s, please.</p></div>\n      <div class="lookup" id="glook" style="right:24px;top:145px"><svg class="i" id="spin2"><use href="#loader"/></svg>Reading 2 references</div>\n      <div class="found" id="gfound" style="left:103px;top:174px;width:224px"><p>Done \u2705</p><p>3 frames on Page 2: cart, payment and success.</p><p>Want the mobile version too?</p></div>\n    </div>\n    <div id="intg">\n      <div class="ints">\n        <div class="int"><span class="ic"><svg class="i"><use href="#linear"/></svg></span><div><b>Linear</b><small>2 teams</small></div></div>\n        <div class="int"><span class="ic"><svg class="i"><use href="#slack"/></svg></span><div><b>Slack</b><small>4 channels</small></div></div>\n        <div class="int"><span class="ic"><svg class="i"><use href="#github"/></svg></span><div><b>GitHub</b><small>5 repos</small></div></div>\n        <div class="int"><span class="ic"><svg class="i"><use href="#plane"/></svg></span><div><b>Plane</b><small>3 projects</small></div></div>\n        <div class="int"><span class="ic"><svg class="i"><use href="#globe"/></svg></span><div><b>Websites</b><small>Live import</small></div></div>\n        <div class="int"><span class="ic"><svg class="i"><use href="#gmail"/></svg></span><div><b>Gmail</b><small>Comment digests</small></div></div>\n      </div>\n      <div class="wire" id="wire"></div>\n      <div class="ai" id="ai"><div><span class="cl"><svg class="i"><use href="#claude"/></svg></span><span><svg class="i"><use href="#openai"/></svg></span><span><svg class="i"><use href="#googlegemini"/></svg></span></div></div>\n    </div>\n    <div class="rockfg" id="rockfg"></div>\n  </section>\n</div>';

function run(root: HTMLElement, scroller: HTMLElement) {
  var $ = function (id) {
      return root.querySelector("#" + id);
    },
    D = scroller,
    all = function (q) {
      return [].slice.call(root.querySelectorAll(q));
    };
  var hero = $("hero"),
    scene = $("scene"),
    nav = $("nav"),
    logo = $("logo"),
    badge = $("badge"),
    h1s = [].slice.call($("h1").children),
    cta = $("cta"),
    hint = $("hint"),
    crm = $("crm"),
    cur = $("cur"),
    spin = $("spin"),
    fps = [].slice.call($("found").children),
    h2s = [].slice.call($("h2").children),
    h2 = $("h2"),
    panel = $("panel"),
    tabs = $("tabs"),
    tab0 = $("tab0"),
    tab1 = $("tab1"),
    bar0 = $("bar0").firstElementChild,
    bar1 = $("bar1").firstElementChild,
    copyA = $("copyA"),
    copyB = $("copyB"),
    pic = $("pic"),
    rock = $("rock"),
    rockfg = $("rockfg"),
    glass = $("glass"),
    gmsg = $("gmsg"),
    glook = $("glook"),
    spin2 = $("spin2"),
    gfound = $("gfound"),
    gfs = [].slice.call(gfound.children),
    ints = all(".int"),
    wire = $("wire"),
    ai = $("ai");
  function cl(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function p(t, a, b) {
    return cl((t - a) / (b - a));
  }
  function eo(x) {
    return 1 - Math.pow(1 - x, 3);
  }
  function eio(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
  function blur(el, k, amt, dy, o) {
    el.style.opacity = (o == null ? k : k * o).toFixed(3);
    el.style.filter = "blur(" + ((1 - k) * (amt || 14)).toFixed(2) + "px)";
    el.style.transform = "translateY(" + ((1 - k) * 10 + (dy || 0)).toFixed(2) + "px)";
  }
  function reveal(el, k) {
    el.style.opacity = k.toFixed(3);
    el.style.maxHeight = (k * 40).toFixed(1) + "px";
    el.style.marginTop = el.previousElementSibling ? (k * 12).toFixed(1) + "px" : "0";
    el.style.filter = "blur(" + ((1 - k) * 4).toFixed(2) + "px)";
  }
  var INTRO = 2.6,
    SPLIT = 0.74;
  // t: seconds since load (plays once); s: scroll progress 0..1 through the whole story
  function render(t, s) {
    /* ---- load: the sky opens, nav, badge, headline line by line, CTA, the card rises behind the grass ---- */
    var grow = eo(p(t, 0.1, 0.9)),
      collapse = eio(p(s, 0.2, 0.32));
    hero.style.height = (1000 * grow - 636 * collapse).toFixed(1) + "px";
    nav.style.opacity = eo(p(t, 0.72, 1)).toFixed(3);
    logo.style.transform = "scale(" + (0.86 + 0.14 * eo(p(t, 0.72, 1.15))).toFixed(3) + ")";
    /* ---- scroll 1: the copy lifts away, the card climbs out of the grass while the agent replies ---- */
    var out = 1 - eio(p(s, 0.015, 0.1)),
      lift = -110 * eio(p(s, 0, 0.12));
    blur(badge, eo(p(t, 0.95, 1.3)), 14, lift * 1.2, out);
    blur(h1s[0], eo(p(t, 1.1, 1.65)), 14, lift, out);
    blur(h1s[1], eo(p(t, 1.32, 1.87)), 14, lift * 0.9, out);
    blur(h1s[2], eo(p(t, 1.55, 2.1)), 14, lift * 0.8, out);
    blur(cta, eo(p(t, 1.85, 2.25)), 14, lift * 0.7, out);
    var up = eo(p(t, 1.3, 2.05)),
      climb = eio(p(s, 0.02, 0.13)),
      sink = eio(p(s, 0.17, 0.24));
    crm.style.transform =
      "translateY(" +
      (150 * (1 - up) - 250 * climb + 330 * sink).toFixed(1) +
      "px) scale(" +
      (1 + climb * 0.04).toFixed(4) +
      ")";
    crm.style.opacity = (up * (1 - p(s, 0.2, 0.25))).toFixed(3);
    scene.style.transform = "scale(" + (1 + 0.045 * climb * (1 - collapse)).toFixed(4) + ")";
    reveal(fps[1], eo(p(s, 0.07, 0.1)));
    reveal(fps[2], eo(p(s, 0.1, 0.13)));
    spin.style.transform = "rotate(" + (s * 2400).toFixed(0) + "deg)";
    var ck = eio(p(s, 0.05, 0.16));
    cur.style.opacity = (eo(p(s, 0.04, 0.07)) * (1 - p(s, 0.17, 0.2))).toFixed(3);
    cur.style.transform =
      "translate(" + (612 - 92 * ck).toFixed(1) + "px," + (40 + 266 * ck).toFixed(1) + "px)";
    hint.style.opacity = (p(t, 2.2, 2.6) * (1 - p(s, 0, 0.015))).toFixed(3);
    /* ---- scroll 2: the hero folds into the header band, the second headline arrives ---- */
    h2.style.opacity = s > 0.27 ? 1 : 0;
    blur(h2s[0], eo(p(s, 0.28, 0.33)));
    blur(h2s[1], eo(p(s, 0.3, 0.35)));
    var pk = eo(p(s, 0.32, 0.4));
    pic.style.opacity = pk.toFixed(3);
    pic.style.filter =
      "blur(" +
      ((1 - pk) * 10).toFixed(2) +
      "px) brightness(" +
      (1 + (1 - pk) * 0.25).toFixed(3) +
      ")";
    panel.style.opacity = eo(p(s, 0.34, 0.4)).toFixed(3);
    tabs.style.opacity = eo(p(s, 0.36, 0.42)).toFixed(3);
    /* ---- scroll 3: Agents tab, the request, the agent reads, replies ---- */
    var sw = eio(p(s, SPLIT - 0.035, SPLIT + 0.035));
    var ak = eo(p(s, 0.38, 0.44));
    copyA.style.opacity = (ak * (1 - sw)).toFixed(3);
    copyA.style.transform = "translateY(" + ((1 - ak) * 10 - sw * 14).toFixed(1) + "px)";
    copyA.style.filter = "blur(" + ((1 - ak) * 6 + sw * 8).toFixed(2) + "px)";
    copyB.style.opacity = sw.toFixed(3);
    copyB.style.transform = "translateY(" + ((1 - sw) * 14).toFixed(1) + "px)";
    copyB.style.filter = "blur(" + ((1 - sw) * 8).toFixed(2) + "px)";
    tab0.classList.toggle("off", sw > 0.5);
    tab1.classList.toggle("off", sw <= 0.5);
    var gk = eo(p(s, 0.4, 0.47)),
      go = 1 - sw;
    glass.style.opacity = (gk * go).toFixed(3);
    glass.style.transform =
      "translateY(" +
      ((1 - gk) * 16).toFixed(1) +
      "px) scale(" +
      (0.97 + gk * 0.03 - sw * 0.03).toFixed(4) +
      ")";
    glass.style.filter = "blur(" + ((1 - gk) * 8 + sw * 8).toFixed(2) + "px)";
    blur(gmsg, eo(p(s, 0.45, 0.49)), 6, -2);
    blur(glook, eo(p(s, 0.5, 0.53)), 6, -4);
    var fk = eo(p(s, 0.54, 0.58));
    gfound.style.opacity = fk.toFixed(3);
    gfound.style.transform = "translateY(" + ((1 - fk) * 8).toFixed(1) + "px)";
    reveal(gfs[1], eo(p(s, 0.59, 0.63)));
    reveal(gfs[2], eo(p(s, 0.64, 0.68)));
    spin2.style.transform = "rotate(" + (s * 2400).toFixed(0) + "deg)";
    /* ---- scroll 4: Integrations tab, the tools stagger in, then the model card ---- */
    ints.forEach(function (el, i) {
      var k = eo(p(s, SPLIT + 0.02 + i * 0.022, SPLIT + 0.09 + i * 0.022));
      el.style.opacity = k.toFixed(3);
      el.style.transform =
        "translateY(" +
        ((1 - k) * 14).toFixed(1) +
        "px) scale(" +
        (0.96 + k * 0.04).toFixed(4) +
        ")";
      el.style.filter = "blur(" + ((1 - k) * 6).toFixed(2) + "px)";
    });
    var wk = eo(p(s, 0.9, 0.94));
    wire.style.opacity = wk.toFixed(3);
    wire.style.transform = "scaleY(" + wk.toFixed(3) + ")";
    var mk = eo(p(s, 0.92, 0.98));
    ai.style.opacity = mk.toFixed(3);
    ai.style.transform = "translateY(" + ((1 - mk) * 10).toFixed(1) + "px)";
    ai.style.filter = "blur(" + ((1 - mk) * 6).toFixed(2) + "px)";
    bar0.style.width = (p(s, 0.4, SPLIT) * 100).toFixed(2) + "%";
    bar0.style.background = sw > 0.5 ? "var(--olive)" : "var(--olive-d)";
    bar1.style.width = (p(s, SPLIT, 1) * 100).toFixed(2) + "%";
    var rz = "scale(" + (1 + 0.04 * p(s, 0.4, 1)).toFixed(4) + ")";
    rock.style.transform = rz;
    rockfg.style.transform = rz;
  }
  if (navigator.webdriver) {
    root.classList.add("still");
    render(9, 0);
    return function () {};
  }
  var t0 = performance.now(),
    sT = 0,
    sC = 0,
    raf = 0;
  function max() {
    return Math.max(1, D.scrollHeight - D.clientHeight);
  }
  function tick(now) {
    var t = (now - t0) / 1000;
    sT = cl(D.scrollTop / max());
    sC += (sT - sC) * 0.12;
    if (Math.abs(sT - sC) < 0.0003) sC = sT;
    render(t, sC);
    raf = t < INTRO || sC !== sT ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (!raf) raf = requestAnimationFrame(tick);
  }
  D.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("resize", wake);
  // the tabs jump the scroll to their part of the story
  function go(s) {
    D.scrollTo({ top: s * max(), behavior: "smooth" });
  }
  tab0.onclick = function () {
    go(0.66);
  };
  tab1.onclick = function () {
    go(1);
  };
  raf = requestAnimationFrame(tick);
  return function () {
    cancelAnimationFrame(raf);
    D.removeEventListener("scroll", wake);
    window.removeEventListener("resize", wake);
    tab0.onclick = tab1.onclick = null;
  };
}

export function BlackWholeLanding({ className = "" }: BlackWholeLandingProps) {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current!,
      pg = page.current!;
    const fit = () => {
      const z = Math.min(el.clientWidth / W, el.clientHeight / H) || 1;
      const vh = el.clientHeight / z;
      pg.style.zoom = String(z);
      pg.style.height = STORY + Math.max(vh, H) + "px";
      pg.style.setProperty("--st", Math.max(0, (vh - H) / 2) + "px");
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    const stop = run(el, el);
    return () => {
      stop();
      ro.disconnect();
    };
  }, []);

  return (
    <div ref={box} className={`fld ${className}`}>
      <style>{CSS}</style>
      <div ref={page} className="fld-body" dangerouslySetInnerHTML={{ __html: MARKUP }} />
    </div>
  );
}

export default BlackWholeLanding;
