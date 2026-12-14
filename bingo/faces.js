// 眼睛、唇心和額頭位置，座標以原立繪高度 560 為基準。
const faces = {
  王: [135,187,113,161,153, "fire"],
  林: [144,187,101,166,140, "wind"],
  陳: [145,189,102,167,139, "frost"],
  蕭: [143,190,93,166,132, "star"],
  黃: [142,190,96,166,135, "bolt"],
  劉: [133,188,120,161,150, "wave"],
  鄭: [132,189,115,161,148, "heart"]
};

function expression(name) {
  const [left,right,y,x,lip,type] = faces[name];
  const flame = '<path fill="#ff3200" d="M0 10C-15 9 -12 -4 -10 -8Q-8 -3 -6 -4Q-9 -13 1 -21Q0 -14 6 -9L8 -14C14 -3 14 9 0 10Z"/><path fill="#ffcf00" d="M0 9Q-10 8 -6 -5L-3 -1L1 -12Q14 7 0 9"/><path fill="#fff9ae" d="M0 8Q-5 6 1 -3Q6 6 0 8"/>';
  const sparkle = '<path fill="#fff" d="M0 -14Q1 -1 12 0Q1 1 0 14Q-1 1 -12 0Q-1 -1 0 -14"/>';
  const symbols = {
    fire: flame,
    wind: '<path fill="#064534" d="M-9 0Q-5 -12 6 -6Q12 1 5 7Q-6 11 -9 0"/><path stroke="#adff39" fill="none" stroke-width="3" d="M-9 0Q-5 10 4 5T0 -5Q-5 -5 -3 1T3 0"/>',
    frost: '<path fill="white" stroke="#00caff" d="M-7 0L0 -7L7 0L0 7Z"/>'+sparkle,
    star: '<path fill="#ffef50" stroke="#7f156a" stroke-width="1.5" d="M0 -13L4 -4L14 -3L6 3L8 12L0 7L-8 12L-6 3L-14 -3L-4 -4Z"/>',
    bolt: '<path fill="#fffb72" stroke="#d95602" stroke-width="1.5" d="M2 -16L-11 3H-2L-4 15L11 -4H3L8 -16Z"/>',
    wave: '<circle r="10" fill="#03396b"/><path fill="#39efff" d="M-10 0Q-1 -12 6 0Q0 -3 1 2T10 1Q8 10 0 10T-10 0"/><circle r="3" cx="-4" cy="-5" fill="white"/>',
    heart: '<path fill="#ff2360" stroke="#a81046" d="M0 11C-25 -5 -7 -17 0 -8C8 -17 25 -5 0 11"/><ellipse fill="white" cx="-6" cy="-5" rx="2.4" ry="1.6"/>'
  };
  const eye = (cx,side) => {
    let wink = side===1 && (type==="wind" || type==="star");
    let lid = wink ? '<ellipse rx="18" ry="11" fill="#ffcfaa"/><path d="M-12 3Q-4 -5 13 -5L-9 3L11 6" stroke="#381819" stroke-width="3" stroke-linejoin="round" fill="none"/>' :
      '<g class="iris '+type+'">'+symbols[type]+'</g>';
    let brow = ["fire","bolt"].includes(type) ?
      '<ellipse cx="-2" cy="-22" rx="23" ry="8" fill="'+(type==="bolt"?"#ffdbb9":"#ffd2ad")+'"/><g class="brow"><path fill="#351a19" d="M-21 -22Q-13 -24 17 -9Q13 -6 8 -8L-15 -17Z"/></g>' : '';
    return '<g transform="translate('+cx+' '+y+')"><g transform="scale('+(-side)+' 1)">'+brow+'</g>'+lid+'</g>';
  };
  let extra = '';
  if(type==="fire") {
    extra='<g transform="translate(205 71)"><g class="anger" stroke-linejoin="round" fill="none">'+
      [0,90,180,270].map(a=>'<g transform="rotate('+a+')"><path stroke="white" stroke-width="6" d="M-17 -4Q-3 -2 -4 -17"/><path stroke="#ee1017" stroke-width="3.6" d="M-17 -4Q-3 -2 -4 -17"/></g>').join('')+'</g></g>';
  } else if(type==="frost") {
    extra='<g class="glint" transform="translate(129 94)"><path d="M0 2H25L12 19H3Z M47 2H78L61 19H50Z" fill="#fff" opacity=".8"/></g>';
  } else if(type==="heart" || type==="star") {
    extra=[-1,1].map(s=>'<g transform="translate('+(x+s*38)+' '+(y+17)+')"><ellipse rx="13" ry="6" fill="#ff5173" opacity=".38"/><path d="M-7 3l4 -6M-1 3l4 -6M5 3l4 -6" stroke="#ee5462" stroke-width="1.6"/></g>').join('');
  } else {
    extra='<g transform="translate('+(right+25)+' '+(y-17)+')"><g class="twinkle">'+sparkle+'</g></g>';
  }
  const shout = '<path fill="#771c28" stroke="#48171e" stroke-width="1.4" d="M-17 1Q-15 -8 0 -8T17 1Q12 17 0 17T-17 1"/><path fill="#fff7de" d="M-15 0Q0 -12 15 0Q0 -3 -15 0"/><path fill="#ff7979" d="M-10 11Q0 3 10 11Q0 20 -10 11"/>';
  const smile = '<path fill="#8b2633" stroke="#582527" stroke-width="1.3" d="M-19 -4Q0 -1 19 -5Q12 13 0 13Q-12 13 -19 -4"/><path fill="white" d="M-17 -3Q0 0 17 -4L13 1Q0 5 -13 1Z"/><path fill="#ff8690" d="M-9 9Q0 3 9 9Q0 15 -9 9"/>';
  const smirk = '<path stroke="#5b2219" stroke-width="2" fill="#fff" d="M-19 1Q0 0 19 -6Q7 11 -19 1Z"/>';
  let mouth = type==="frost"?smirk:["fire","wave","bolt"].includes(type)?shout:smile;
  return '<svg class="face" width="330" height="220"><g class="react">'+eye(left,-1)+eye(right,1)+extra+
    '<g transform="translate('+x+' '+lip+')"><ellipse rx="23" ry="10" fill="'+(type==="bolt"?"#ffdbb9":"#ffd2ad")+'"/><g class="mouth">'+mouth+'</g></g></g></svg>';
}
