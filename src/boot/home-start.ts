/**
 * Home for a phone that was here before, from its own memory. On a far-away
 * line the page itself takes seconds to arrive, while all that the first posts
 * need is on the phone: the look, the page's shape, the code that draws them,
 * and the posts as they were saved (first-posts-record.ts).
 *
 * public/sw.js sends this ahead of a page that is not there soon, and the
 * browser reads the two as one document. All of it may stand in a <head>, so
 * the page's own head and body follow as if nothing had come before.
 */
export const HOME_START_CACHE = 'riftn-home-start';
export const HOME_START_KEY = '/home-start';
/** What it draws in, until the page's #root shows the same (first-posts.ts). */
export const HOME_START_ID = 'home-start';

const STYLE = `#${HOME_START_ID}{position:absolute;top:0;left:0;right:0;z-index:2147483646;height:auto;min-height:100dvh}`;

/**
 * A browser paints nothing before there is a <body>, so it gets an empty one
 * until the page's own comes. By then nothing may be left that the page would
 * take for its own, and nothing of the page may shine through. The page takes
 * this away itself (first-posts.ts); one that does not know of it, or that
 * stopped halfway, does not stay behind it for long.
 */
const OPEN = `(function(){
var d=document,h=d.documentElement,b=d.createElement('body'),s=d.createElement('div');
s.id='${HOME_START_ID}';s.dataset.homeStart='';
s.append(d.importNode(d.querySelector('template[data-home-start]').content,true));
h.append(b,s);
[s,b,h].some(function(e){var c=getComputedStyle(e).backgroundColor;return !/^(transparent|rgba\\(.*, 0\\))?$/.test(c)&&(s.style.setProperty('background',c,'important'),1)});
new MutationObserver(function(_,o){
if(h.querySelectorAll(':scope>body').length<2)return;
o.disconnect();b.remove();delete h.dataset.firstPosts;
var n=0,t=setInterval(function(){
var r=d.getElementById('root');
if(++n<30&&!(r&&!r.querySelector('.bskel')))return;
clearInterval(t);d.querySelectorAll('[data-home-start]').forEach(function(e){e.remove()})
},200)
}).observe(h,{childList:true})
})()`;

/** The page makes its own of these. And a filter in the address is not Home as it was. */
const CLOSE = `(function(){
var d=document,s=d.documentElement.dataset;
['__firstCards','__queueCode','__DEHUB_BOOST__','__firstPhoto','__firstPosts__'].forEach(function(n){delete window[n]});
if(!('bootHome' in s)||location.search||location.hash)d.querySelectorAll('[data-home-start]').forEach(function(e){e.remove()})
})()`;

/** Loading any stylesheet once there is a <body> is what makes the browser start to paint. */
const PAINT = '<style data-home-start>@import url("data:text/css,x%7B%7D");</style>';

const only = (html: string, from: RegExp, to: string) => {
  const start = from.exec(html);
  const end = start ? html.indexOf(to, start.index + start[0].length) : -1;
  return start && end > 0 ? html.slice(start.index + start[0].length, end) : null;
};

/** Takes it out of the page as it was last sent. Null when that page is not built the way this expects. */
export function homeStart(page: string): string | null {
  const head = page.slice(0, page.indexOf('</head>')).replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
  const viewport = /<meta name="viewport"[^>]*>/.exec(head)?.[0];
  const look = only(head, /<script data-look>/, '</script>');
  const place = only(page, /<script data-boot-path>/, '</script>');
  const posts = only(page, /<script data-first-posts-code>/, '</script>');
  const shape = only(page, /<div id="root">/, '</div>\n    <!-- Puts the first posts');
  // What is said of the place the app draws in goes for this one too.
  const styles = [...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(([, css]) => css.replace(/#root/g, `:is(#root,#${HOME_START_ID})`));
  if (!viewport || !look || !place || !posts || !shape || !styles.length) return null;
  return '<!DOCTYPE html><html><head><meta charset="UTF-8">' + viewport + '<meta name="color-scheme" content="dark light">'
    + `<script>${look}</script>`
    + [...styles, STYLE].map(css => `<style data-home-start>${css}</style>`).join('')
    + `<template data-home-start>${shape}</template><script>${place}</script><script>${OPEN}</script>`
    + `<script>${posts}</script><script>${CLOSE}</script>${PAINT}\n`;
}
