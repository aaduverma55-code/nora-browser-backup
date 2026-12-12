package com.norabrowser;

import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Built-in browser-wide ad, tracker, and popunder blocker for NORA Browser Android.
 */
public final class AdBlocker {

    private static final Set<String> AD_DOMAINS = new HashSet<>(Arrays.asList(
            "doubleclick.net",
            "doubleclick.com",
            "static.doubleclick.net",
            "googleads.g.doubleclick.net",
            "googlesyndication.com",
            "googleadservices.com",
            "pagead2.googlesyndication.com",
            "adservice.google.com",
            "adservice.google.co.in",
            "imasdk.googleapis.com",
            "ads.youtube.com",
            "taboola.com",
            "outbrain.com",
            "popads.net",
            "popcash.net",
            "propellerads.com",
            "propellerclick.com",
            "adnxs.com",
            "amazon-adsystem.com",
            "criteo.com",
            "criteo.net",
            "pubmatic.com",
            "rubiconproject.com",
            "openx.net",
            "scorecardresearch.com",
            "moatads.com",
            "adroll.com",
            "adsrvr.org",
            "mgid.com",
            "revcontent.com",
            "yieldmo.com",
            "bidswitch.net",
            "casalemedia.com",
            "zedo.com",
            "serving-sys.com",
            "demdex.net",
            "quantserve.com",
            "hotjar.com",
            "clarity.ms",
            "mc.yandex.ru",
            "analytics.tiktok.com",
            "adsterra.com",
            "effectivegatecpm.com",
            "highperformanceformat.com",
            "monetag.com",
            "exoclick.com",
            "hilltopads.net",
            "clickadu.com",
            "trafficjunky.net",
            "juicyads.com",
            "ad-maven.com",
            "galaksion.com",
            "richpush.co",
            "onclicka.com",
            "acscdn.com",
            "a-ads.com",
            "onclickalgo.com",
            "onclkds.com",
            "oclasrv.com",
            "realsrv.com",
            "tsyndicate.com",
            "exosrv.com",
            "magsrv.com",
            "trackwilltrk.com",
            "dtscout.com",
            "pushame.com",
            "pushance.com",
            "notifpush.com",
            "propush.me",
            "adspyglass.com",
            "bidgear.com",
            "revrtb.com",
            "rtbpop.com",
            "poprtb.com",
            "popunderjs.com",
            "ero-advertising.com",
            "trafficstars.com",
            "plugrush.com",
            "adnium.com",
            "adxpansion.com",
            "clkmon.com",
            "clkrev.com",
            "go2cloud.org",
            "voluumtrk.com",
            "bemobtrk.com",
            "keitaro.io",
            "redtrack.io",
            "clickdealer.com",
            "cpabuild.com",
            "ogads.com",
            "cpalead.com",
            "adworkmedia.com",
            "mobidea.com",
            "alwingulla.com",
            "whoursie.com",
            "s0.2mdn.net",
            "2mdn.net",
            "tpc.googlesyndication.com",
            "ade.googlesyndication.com",
            "fundingchoicesmessages.google.com",
            "pagead2.googleadservices.com",
            "www.googleadservices.com",
            "ad-delivery.net",
            "smartadserver.com",
            "33across.com",
            "sovrn.com",
            "adform.net",
            "tapjoy.com",
            "ironsrc.com",
            "ezoic.net",
            "ezojs.com",
            "mediavine.com",
            "adpushup.com",
            "buysellads.com",
            "nitropay.com",
            "playwire.com",
            "ads.yahoo.com",
            "ads.twitter.com",
            "ads.tiktok.com",
            "ads.reddit.com",
            "events.reddit.com",
            "ads.pinterest.com",
            "analytics.google.com",
            "media.net",
            "adcolony.com",
            "applovin.com",
            "unityads.unity3d.com",
            "vungle.com",
            "chartboost.com",
            "inmobi.com",
            "mopub.com",
            "smaato.net",
            "appnexus.com",
            "indexexchange.com",
            "sharethrough.com",
            "triplelift.com",
            "teads.tv",
            "spotxchange.com",
            "springserve.com",
            "innovid.com",
            "flashtalking.com",
            "sizmek.com",
            "nativo.com",
            "zemanta.com",
            "krxd.net",
            "bluekai.com",
            "doubleverify.com",
            "adsafeprotected.com",
            "pixel.facebook.com",
            "connect.facebook.net",
            "bat.bing.com",
            "google-analytics.com",
            "googletagmanager.com"
    ));

    private static final Pattern AD_URL_PATTERN = Pattern.compile(
            "(facebook\\.net/en_US/fbevents\\.js"
                    + "|adservice\\.google\\."
                    + "|google-analytics\\.com/(analytics|collect|g/collect)"
                    + "|googletagmanager\\.com/(gtm|gtag)/js"
                    + "|/api/stats/ads"
                    + "|/api/stats/atr"
                    + "|/pagead/"
                    + "|/ptracking"
                    + "|/get_midroll_info"
                    + "|/youtubei/v1/player/ad_break"
                    + "|googlevideo\\.com/videoplayback\\?.*[&?]oad="
                    + "|/ads/"
                    + "|/adserver/"
                    + "|(?:^|/)(?:ad[-_]?banner|banner[-_]?ad)(?:[/?#._-]|$)"
                    + "|popunder"
                    + "|/(pop|pu|popunder|adframe)\\.js(?:$|\\?)"
                    + "|punder"
                    + "|clickunder"
                    + "|interstitial"
                    + "|/vast\\."
                    + "|/vpaid"
                    + "|zoneid="
                    + "|popunder="
                    + "|/(beacon|clickping|adclick|trackclick)\\b)",
            Pattern.CASE_INSENSITIVE
    );

    public static final String COSMETIC_BLOCK_JS =
            "(function(){"
                    + "try{"
                    + "if(!document.getElementById('nora-adblock-style')){"
                    + "var s=document.createElement('style');"
                    + "s.id='nora-adblock-style';"
                    + "s.textContent='ins.adsbygoogle,[id^=\"google_ads_\"],[id^=\"div-gpt-ad\"],[id^=\"ad-container\"],[id^=\"ad_container\"],[id$=\"-ad-container\"],[id$=\"_ad_container\"],.ad-container,.ad_container,.ad-banner,.ad_banner,[class^=\"ad-banner\"],[class*=\" ad-banner\"],.advertisement,.adsbox,[data-ad-slot],[data-ad-unit],[data-ad-client],[data-ad],.sticky-ad,.floating-ad,.bottom-ad,.popup-ad,.ad-overlay,.sponsored-card,[aria-label=\"Advertisement\"],iframe[src*=\"doubleclick\"],iframe[src*=\"googlesyndication\"],iframe[src*=\"adsterra\"],iframe[src*=\"exoclick\"],iframe[src*=\"popads\"],iframe[src*=\"a-ads\"],iframe[src*=\"magsrv\"],#player-ads,#masthead-ad,ytd-ad-slot-renderer,ytd-promoted-sparkles-web-renderer,ytd-banner-promo-renderer,ytd-in-feed-ad-layout-renderer,ytm-ad-slot-renderer,ytm-promoted-sparkles-web-renderer,ytm-promoted-sparkles-text-search-renderer,ytm-companion-ad-renderer,ytm-promoted-video-renderer,yt-mealbar-promo-renderer,.ytp-ad-module,.ytp-ad-overlay-container,.ytp-ad-text-overlay,.ytp-ad-player-overlay,.ytp-ad-player-overlay-layout,.video-ads,[is-sponsored]{display:none!important;visibility:hidden!important;height:0!important;min-height:0!important;pointer-events:none!important;}';"
                    + "(document.head||document.documentElement).appendChild(s);"
                    + "}"
                    + "if(!window.__noraPopupGuard){"
                    + "window.__noraPopupGuard=true;"
                    + "var lastOpen=0;"
                    + "var blockedAdRe=/(doubleclick|googlesyndication|googleadservices|adservice|popads|popcash|propeller|adsterra|exoclick|hilltopads|clickadu|trafficjunky|juicyads|ad-maven|galaksion|onclicka|monetag|acscdn|magsrv|tsyndicate|popunder|clickunder|adserver)/i;"
                    + "window.open=function(u){var n=Date.now();if(!u||typeof u!=='string'||(n-lastOpen)<1200)return null;var tr=u.trim();if(blockedAdRe.test(tr))return null;if(!(navigator.userActivation&&navigator.userActivation.isActive))return null;try{var tu=new URL(tr,location.href);var so=tu.origin===location.origin;var auth=/^(accounts\\.google\\.com|github\\.com|login\\.microsoftonline\\.com|appleid\\.apple\\.com)$/i.test(tu.hostname);if((so||auth)&&/^https?:$/i.test(tu.protocol)){lastOpen=n;location.assign(tu.href);}}catch(e){}return null;};"
                    + "window.showModalDialog=function(){return null;};"
                    + "if(typeof navigator.sendBeacon==='function'){var ob=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=function(u,d){if(typeof u==='string'&&/(ads|track|beacon|analytics|doubleclick|googlesyndication|popads|adsterra|exoclick)/i.test(u))return true;return ob(u,d);};}"
                    + "['pointerdown','mousedown','click'].forEach(function(ev){"
                    + "window.addEventListener(ev,function(e){"
                    + "try{var t=e.target;if(t&&t!==document.body&&t!==document.documentElement){var cs=getComputedStyle(t);var z=parseInt(cs.zIndex,10);var r=t.getBoundingClientRect();"
                    + "if((cs.position==='fixed'||cs.position==='absolute')&&z>=999&&r.width>=innerWidth*0.7&&r.height>=innerHeight*0.7&&!t.querySelector('video,input,form,button')&&((cs.opacity&&parseFloat(cs.opacity)<0.1)||cs.backgroundColor==='transparent'||cs.backgroundColor==='rgba(0, 0, 0, 0)'||!(t.innerText||'').trim())){"
                    + "t.style.setProperty('display','none','important');t.style.setProperty('pointer-events','none','important');e.preventDefault();e.stopPropagation();return;}}"
                    + "if(ev==='click'&&e.isTrusted){var a=t&&t.closest?t.closest('a[target=\"_blank\"]'):null;if(a)a.removeAttribute('target');var pl=t&&t.closest?t.closest('a[ping]'):null;if(pl)pl.removeAttribute('ping');}"
                    + "}catch(err){}},true);});"
                    + "var cleanMed=function(){try{var hr=location.href||'';var tx=(document.title||'')+' '+((document.body&&document.body.innerText)?document.body.innerText.slice(0,1200):'');if(!/[?&](mp|mp_key)=/i.test(hr)&&!/Mediator Page|Click on Continue Button to Verify|Please Wait.*Seconds|Generating Link/i.test(tx))return;document.querySelectorAll('iframe,ins,[class*=\"ad-\"],[id*=\"ad-\"],[class*=\"banner\"],[id*=\"banner\"]').forEach(function(el){el.style.setProperty('display','none','important');});var btns=Array.from(document.querySelectorAll('a,button,input[type=\"submit\"],input[type=\"button\"]'));var b=btns.find(function(el){if(el.disabled||el.offsetParent===null)return false;var lb=((el.innerText||el.value||'')+' '+(el.id||'')+' '+(el.className||'')).trim();return /\\b(continue|verify|get link|go to link|proceed|next|download now)\\b/i.test(lb)&&!/ad|sponsor/i.test(lb);});if(b&&!window.__noraMedAdv){window.__noraMedAdv=true;b.style.setProperty('outline','2px solid #38bdf8','important');setTimeout(function(){try{if(b.tagName==='A'&&b.href&&/^https?:\\/\\//i.test(b.href))location.assign(b.href);else b.click();}catch(e){}},450);}}catch(e){}};"
                    + "cleanMed();setInterval(cleanMed,1000);"
                    + "}"
                    + "}catch(e){}"
                    + "})();";

    public static final String YOUTUBE_AD_SKIPPER_JS =
            "(function(){"
                    + "if(window.__noraYtAdSkipperInstalled)return;"
                    + "window.__noraYtAdSkipperInstalled=true;"
                    + "var strip=function(o){if(!o||typeof o!=='object')return o;try{delete o.adPlacements;delete o.playerAds;delete o.adSlots;delete o.adBreakHeartbeatParams;if(o.playerResponse)strip(o.playerResponse);}catch(e){}return o;};"
                    + "try{if(window.ytInitialPlayerResponse)strip(window.ytInitialPlayerResponse);"
                    + "if(typeof window.fetch==='function'){var of=window.fetch.bind(window);window.fetch=async function(i,init){var u=typeof i==='string'?i:(i&&i.url)||'';if(/\\/api\\/stats\\/ads|\\/api\\/stats\\/atr|\\/pagead\\/|\\/ptracking|\\/get_midroll_info|\\/youtubei\\/v1\\/player\\/ad_break/i.test(u))return new Response('',{status:204});var r=await of(i,init);if(/\\/youtubei\\/v1\\/(player|next|reel\\/reel_item_watch)/i.test(u)){try{var oj=r.json.bind(r);r.json=async function(){return strip(await oj());};}catch(e){}}return r;};}}catch(e){}"
                    + "var wasMuted=null;"
                    + "var skipAds=function(){try{if(window.ytInitialPlayerResponse)strip(window.ytInitialPlayerResponse);"
                    + "var sels=['.ytp-skip-ad-button','.ytp-ad-skip-button','.ytp-ad-skip-button-modern','button[class*=\"ytp-ad-skip\"]','.ytm-skip-ad-button'];"
                    + "for(var i=0;i<sels.length;i++){var b=document.querySelector(sels[i]);if(b&&b.offsetParent!==null)b.click();}"
                    + "var p=document.querySelector('.html5-video-player,#movie_player');"
                    + "var ad=(p&&(p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting')))||!!document.querySelector('.ytp-ad-player-overlay,.ytp-ad-player-overlay-layout');"
                    + "var v=document.querySelector('video.html5-main-video')||document.querySelector('video');"
                    + "if(ad&&v){if(wasMuted===null)wasMuted=v.muted;v.muted=true;if(isFinite(v.duration)&&v.duration>0)v.currentTime=Math.max(0,v.duration-0.05);else v.playbackRate=16;}"
                    + "else if(!ad&&v&&wasMuted!==null){v.muted=wasMuted;v.playbackRate=1;wasMuted=null;}"
                    + "}catch(e){}};"
                    + "skipAds();if(document.body){new MutationObserver(skipAds).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});}"
                    + "setInterval(skipAds,350);"
                    + "})();";

    private AdBlocker() {
    }

    public static boolean isAdUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) {
            return false;
        }
        String lower = rawUrl.toLowerCase(Locale.US);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            return false;
        }
        Uri uri = Uri.parse(rawUrl);
        String host = uri.getHost();
        if (host != null && isAdHost(host.toLowerCase(Locale.US))) {
            return true;
        }
        return AD_URL_PATTERN.matcher(rawUrl).find();
    }

    public static boolean isAdHost(String host) {
        if (host == null || host.isEmpty()) {
            return false;
        }
        if (AD_DOMAINS.contains(host)) {
            return true;
        }
        int dot = host.indexOf('.');
        while (dot != -1) {
            String parent = host.substring(dot + 1);
            if (AD_DOMAINS.contains(parent)) {
                return true;
            }
            dot = host.indexOf('.', dot + 1);
        }
        return false;
    }

    public static WebResourceResponse emptyResponse() {
        return new WebResourceResponse(
                "text/plain",
                "utf-8",
                new ByteArrayInputStream(new byte[0])
        );
    }
}
