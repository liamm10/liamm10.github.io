/* =========================================================
   CASE STUDY JOURNEY
   Draws one road through the phases of [data-journey] and builds it as
   the reader scrolls.

   Geometry. Every surface is a flat slab seen from slightly above: a
   top face, and a front face hanging below each edge that faces the
   reader. Turns are circular arcs of one radius, cut into short flat
   facets; each facet's front face takes its own flat shade, so the road
   curves smoothly but still reads as low-poly. Each phase's .ph-plat is
   a platform of the same material: the road docks flush into its top
   edge and leaves from its bottom edge.

   The fork. A phase with a .ph-dead has no platform. The road turns off
   toward it, runs past it and ends at a closed barrier; the explanation
   sits inside the bend. The main road waits at the junction until the
   reader has met the dead end, then carries on to the next platform.
   Branch and main road share one surface: all edges are drawn before
   all tops, so where they overlap there is no seam.

   Choreography. The road's head tracks a line at FOCUS of the viewport.
   A heading appears a little before the road reaches it, a platform
   when the road arrives. Once shown, content stays shown: scrolling
   back only takes the road away. Reduced motion shows everything at
   once. Without this script the phases read as plain framed blocks.
   ========================================================= */
(function(){
  'use strict';
  var root=document.querySelector('[data-journey]');
  if(!root||!document.createElementNS||!window.requestAnimationFrame) return;
  var phases=[].slice.call(root.querySelectorAll('.ph'));
  if(!phases.length) return;

  var NS='http://www.w3.org/2000/svg';
  var FOCUS=.62;   /* the road's head, as a share of the viewport */
  var LEAD=.12;    /* a heading shows this far (share of viewport) before the road reaches it */
  var SEG=6;       /* facets per quarter turn */
  var motion=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};

  /* Road and platform colours from the Figma sketch. */
  var C={
    top:'#D8D7D1', edge:'#C4C3BC',
    pTop:'#ECEBE6', pLine:'#C7C5BE', pFace:'#CDCBC4',
    barTop:'#8E8D87', barFace:'#55544F', barLeg:'#6A6964'
  };
  /* Front-face shades, lit from the upper left: one per 20 degrees of
     facing, from down-left (lighter) through down to down-right. */
  var SH=(function(){
    var base=[174,173,166], left=[196,195,188], right=[157,156,149], out=[];
    for(var b=0;b<9;b++){
      var t=(b-4)/4, to=t<0?left:right, a=Math.abs(t);
      out.push('rgb('+base.map(function(v,k){return Math.round(v+(to[k]-v)*a);}).join(',')+')');
    }
    return out;
  })();

  function el(tag,attrs,parent){
    var n=document.createElementNS(NS,tag);
    for(var k in attrs) n.setAttribute(k,attrs[k]);
    if(parent) parent.appendChild(n);
    return n;
  }
  function f(n){return Math.round(n*10)/10;}
  function px(v,fb){var n=parseFloat(v);return isNaN(n)?fb:n;}

  /* Layers, back to front: front faces, platform tops, road edges, road
     tops, barriers. */
  var svg=el('svg',{'class':'j-road','aria-hidden':'true',focusable:'false'});
  var gFaces=el('g',{},svg), gPlats=el('g',{},svg), gEdge=el('g',{},svg), gTop=el('g',{},svg), gBar=el('g',{},svg);
  root.insertBefore(svg,root.firstChild);
  root.classList.add('has-road');

  function slab(){
    return {face:el('rect',{fill:C.pFace},gFaces), top:el('rect',{fill:C.pTop,stroke:C.pLine},gPlats)};
  }
  function road(){
    return {
      faces:SH.map(function(c){return el('path',{fill:c},gFaces);}),
      edge:el('path',{fill:'none',stroke:C.edge,'stroke-linejoin':'miter','stroke-linecap':'butt'},gEdge),
      top:el('path',{fill:'none',stroke:C.top,'stroke-linejoin':'miter','stroke-linecap':'butt'},gTop),
      pts:[],cum:[],total:0,keys:[[0,0],[1,0]],open:false,drawn:-1
    };
  }
  function barrier(){
    var g=el('g',{'class':'j-bar j-off'},gBar);
    return {g:g,
      legA:el('rect',{fill:C.barLeg},g), legB:el('rect',{fill:C.barLeg},g),
      face:el('rect',{fill:C.barFace},g), top:el('rect',{fill:C.barTop},g)};
  }

  /* One record per phase: its heading, its platform or its dead end. */
  var stops=phases.map(function(p){
    var s={head:p.querySelector('.ph-head'), plat:p.querySelector('.ph-plat'), dead:p.querySelector('.ph-dead')};
    if(s.plat){s.slab=slab();s.road=road();}
    if(s.dead){s.branch=road();s.branch.open=true;s.bar=barrier();}
    return s;
  });
  var pad=slab();
  var roads=[];
  stops.forEach(function(s){if(s.road) roads.push(s.road);if(s.branch) roads.push(s.branch);});

  var geo=null;

  function setRect(r,x,y,w,h){
    r.setAttribute('x',f(x));r.setAttribute('y',f(y));
    r.setAttribute('width',f(Math.max(0,w)));r.setAttribute('height',f(Math.max(0,h)));
  }

  /* A polyline of corners, with every corner rounded to radius R and
     each arc cut into flat facets. The radius shrinks where a stretch is
     too short to hold it. */
  function fillet(c,R){
    var out=[c[0]];
    for(var k=1;k<c.length-1;k++){
      var p=c[k], a=c[k-1], b=c[k+1];
      var ux=p[0]-a[0], uy=p[1]-a[1], lu=Math.sqrt(ux*ux+uy*uy)||1;
      var vx=b[0]-p[0], vy=b[1]-p[1], lv=Math.sqrt(vx*vx+vy*vy)||1;
      ux/=lu;uy/=lu;vx/=lv;vy/=lv;
      var cr=ux*vy-uy*vx;
      if(Math.abs(cr)<1e-6){out.push(p);continue;}
      var th=Math.acos(Math.max(-1,Math.min(1,ux*vx+uy*vy)));
      var tn=Math.tan(th/2);
      var t=Math.min(R*tn,lu/2,lv/2), r=t/tn, sg=cr>0?1:-1;
      var t1=[p[0]-ux*t,p[1]-uy*t];
      var cx=t1[0]-uy*r*sg, cy=t1[1]+ux*r*sg;
      var a1=Math.atan2(t1[1]-cy,t1[0]-cx);
      var n=Math.max(2,Math.ceil(th/(Math.PI/2)*SEG));
      for(var i=0;i<=n;i++){
        var an=a1+sg*th*i/n;
        out.push([cx+r*Math.cos(an),cy+r*Math.sin(an)]);
      }
    }
    out.push(c[c.length-1]);
    return out;
  }

  function setRoad(rd,pts,keys){
    var cum=[0];
    for(var k=1;k<pts.length;k++){
      var dx=pts[k][0]-pts[k-1][0], dy=pts[k][1]-pts[k-1][1];
      cum.push(cum[k-1]+Math.sqrt(dx*dx+dy*dy));
    }
    rd.pts=pts;rd.cum=cum;rd.total=cum[cum.length-1];
    rd.keys=keys.map(function(q){return [q[0],q[1]==='end'?rd.total:q[1]];});
    rd.drawn=-1;
  }
  /* Length along the road up to the point nearest height y (for a road
     that runs straight down there). */
  function lengthAt(rd,y){
    for(var k=1;k<rd.pts.length;k++){
      var a=rd.pts[k-1], b=rd.pts[k];
      if(y<=b[1]&&y>=a[1]){
        var t=(b[1]-a[1])?(y-a[1])/(b[1]-a[1]):0;
        return rd.cum[k-1]+(rd.cum[k]-rd.cum[k-1])*t;
      }
    }
    return 0;
  }

  function layout(){
    var lr=root.getBoundingClientRect();
    var cs=getComputedStyle(root);
    var W=px(cs.getPropertyValue('--W'),92);
    var D=px(cs.getPropertyValue('--d'),14);
    var cg=px(cs.getPropertyValue('--cg'),24);
    var vh=window.innerHeight;
    var wide=window.innerWidth>=900;
    var still=!!motion.matches;
    var R=Math.round(W*1.6);

    var p0=phases[0].getBoundingClientRect();
    var cl=p0.left-lr.left, cw=p0.width;
    var colw=(cw-11*cg)/12, half=(6*colw+5*cg)/2;
    var laneL=wide?cl+half:cl+W/2+6;
    var laneR=wide?cl+cw-half:laneL;

    function box(e){
      var r=e.getBoundingClientRect();
      return {x:r.left-lr.left,y:r.top-lr.top,w:r.width,h:r.height,b:r.bottom-lr.top,r:r.right-lr.left};
    }
    var items=[];
    function watch(e,y,s){items.push({el:e,y:y,slab:s||null});}

    /* Start pad, under the "What I owned" block. */
    var firstPlat=null;
    stops.some(function(s){return s.plat&&(firstPlat=box(s.plat));});
    var padW=wide?W+56:W+16, padH=wide?W+36:W+8;
    var yS=Math.max(padH/2+8,firstPlat.y*(wide?.42:.5));
    setRect(pad.top,cl+.5,yS-padH/2+.5,padW-1,padH-1);
    setRect(pad.face,cl,yS+padH/2,padW,D);

    var prev=null, fork=null;
    stops.forEach(function(s,i){
      var ph=box(phases[i]);
      if(s.head) watch(s.head,box(s.head).y-vh*LEAD);
      if(s.dead){fork={s:s,d:box(s.dead),pt:px(getComputedStyle(s.dead).paddingTop,W)};return;}
      if(!s.plat) return;

      var r=box(s.plat);
      var narrow=r.w<cw*.8, entry, exit;
      if(!wide) entry=exit=laneL;
      else if(narrow) entry=exit=r.x+r.w/2;
      else {
        entry=prev?prev.x:r.x+r.w/2;
        var ex=s.plat.getAttribute('data-exit');
        exit=ex==='r'?laneR:ex==='l'?laneL:entry;
      }

      setRect(s.slab.top,r.x+.5,r.y+.5,r.w-1,r.h-1);
      setRect(s.slab.face,r.x,r.b,r.w,D);
      watch(s.plat,r.y,s.slab);

      var pts, keys;
      if(!prev){
        var c=wide&&entry-R>cl+padW
          ?[[cl+padW-1,yS],[entry,yS],[entry,r.y+1]]
          :[[entry,yS+padH/2-1],[entry,r.y+1]];
        pts=fillet(c,R);keys=[[yS-padH,0],[r.y,'end']];
      } else {
        var x1=prev.x, y1=prev.b-1, x2=entry, y2=r.y+1;
        if(Math.abs(x2-x1)<1.3*W||fork){x1=x2=fork?x1:x2;}
        if(x1===x2){
          pts=[[x1,y1],[x1,y2]];
        } else {
          var yc=Math.round((prev.bottom+ph.y)/2);
          pts=fillet([[x1,y1],[x1,yc],[x2,yc],[x2,y2]],R);
        }
        keys=[[prev.b,0],[r.y,'end']];
        if(!fork) entry=x2;
      }
      setRoad(s.road,pts,keys);

      /* The fork: the branch leaves this stretch of main road. */
      if(fork){
        var d=fork.d, xm=pts[0][0];
        var ya=d.y+W/2, y0=ya-R;
        var dir=(d.x+d.w/2)<xm?-1:1;
        var xd=dir<0?d.x+W/2+2:d.r-W/2-2;
        var ye=d.y+fork.pt+(wide?150:96);
        /* The road reaches the junction a little ahead of the reader, so
           the branch has room to run; it reaches the barrier as the
           explanation arrives at reading height, and the main road
           carries on once that has been read. */
        var meet=Math.max(prev.b+1,y0-vh*.25);
        var done=d.y+fork.pt, resume=Math.min(done+vh*.2,r.y-2);
        var b=fork.s.branch;
        /* Starts a few pixels up the main road, so the two surfaces overlap
           rather than butt together. */
        setRoad(b,[[xm,y0-6]].concat(fillet([[xm,y0],[xm,ya],[xd,ya],[xd,ye]],R)),[[meet-6,0],[done,'end']]);
        var Lj=lengthAt(s.road,y0);
        setRoad(s.road,pts,[[prev.b,0],[meet,Lj],[resume,Lj],[r.y,'end']]);
        watch(fork.s.dead,done);

        /* A sawhorse barrier across the end of the branch. */
        var bar=fork.s.bar, H=W*.42, over=W*.1, hp=Math.max(3,W*.16), tp=Math.max(3,W*.13), lw=Math.max(2,W*.07);
        var yb=ye-W*.5, x0=xd-W/2-over, bw=W+2*over;
        setRect(bar.legA,x0+bw*.14,yb-H+hp,lw,H-hp);
        setRect(bar.legB,x0+bw*.86-lw,yb-H+hp,lw,H-hp);
        setRect(bar.face,x0,yb-H,bw,hp);
        setRect(bar.top,x0,yb-H-tp,bw,tp);
        fork.s.bar.end=done;
        fork=null;
      }
      prev={x:exit,b:r.b,bottom:ph.b-px(getComputedStyle(phases[i]).paddingBottom,0)};
    });

    root.classList.toggle('is-live',!still);
    items.forEach(function(it){
      it.on=still||it.el.classList.contains('is-in');
      if(it.slab){
        it.slab.top.classList.toggle('j-off',!it.on);
        it.slab.face.classList.toggle('j-off',!it.on);
      }
    });
    geo={W:W,D:D,still:still,items:items};
    roads.forEach(function(rd){rd.drawn=-1;});
    update();
  }

  /* The road up to length L, as a list of points. */
  function cut(rd,L){
    var out=[rd.pts[0]];
    for(var k=1;k<rd.pts.length;k++){
      if(rd.cum[k]<=L){out.push(rd.pts[k]);continue;}
      var seg=rd.cum[k]-rd.cum[k-1], t=seg>0?(L-rd.cum[k-1])/seg:0;
      var a=rd.pts[k-1], b=rd.pts[k];
      if(t>0) out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      break;
    }
    return out;
  }
  function quad(a,b,D){
    return 'M'+f(a[0])+' '+f(a[1])+'L'+f(b[0])+' '+f(b[1])+'L'+f(b[0])+' '+f(b[1]+D)+'L'+f(a[0])+' '+f(a[1]+D)+'Z';
  }

  function draw(rd,L){
    var W=geo.W, D=geo.D, k;
    var pts=L>.5?cut(rd,L):[];
    if(pts.length<2){
      rd.faces.forEach(function(p){p.setAttribute('d','');});
      rd.edge.setAttribute('d','');rd.top.setAttribute('d','');
      return;
    }
    var d='M'+pts.map(function(p){return f(p[0])+' '+f(p[1]);}).join('L');
    rd.top.setAttribute('d',d);rd.top.setAttribute('stroke-width',f(W));
    rd.edge.setAttribute('d',d);rd.edge.setAttribute('stroke-width',f(W+2));

    var t=[], n=[];
    for(k=0;k<pts.length-1;k++){
      var dx=pts[k+1][0]-pts[k][0], dy=pts[k+1][1]-pts[k][1], m=Math.sqrt(dx*dx+dy*dy)||1;
      t.push([dx/m,dy/m]);n.push([-dy/m,dx/m]);
    }
    /* Mitred edge points on both sides. */
    var sp=[], sm=[], h=W/2;
    for(k=0;k<pts.length;k++){
      var o;
      if(k===0) o=[n[0][0]*h,n[0][1]*h];
      else if(k===pts.length-1) o=[n[k-1][0]*h,n[k-1][1]*h];
      else {
        var bx=n[k-1][0]+n[k][0], by=n[k-1][1]+n[k][1], bm=Math.sqrt(bx*bx+by*by)||1;
        bx/=bm;by/=bm;
        var s=h/(bx*n[k][0]+by*n[k][1]);
        o=[bx*s,by*s];
      }
      sp.push([pts[k][0]+o[0],pts[k][1]+o[1]]);
      sm.push([pts[k][0]-o[0],pts[k][1]-o[1]]);
    }
    var shade=SH.map(function(){return '';});
    function face(a,b,ox,oy){
      if(oy<.02) return;
      var deg=Math.atan2(ox,oy)*180/Math.PI;
      var i=Math.max(0,Math.min(8,Math.round(deg/20)+4));
      shade[i]+=quad(a,b,D);
    }
    for(k=0;k<pts.length-1;k++){
      face(sp[k],sp[k+1],n[k][0],n[k][1]);
      face(sm[k],sm[k+1],-n[k][0],-n[k][1]);
    }
    /* The open end: while the road is still being built, and always at a
       dead end. */
    if(rd.open||L<rd.total-.5){
      var e=pts.length-1, te=t[e-1];
      face(sm[e],sp[e],te[0],te[1]);
    }
    rd.faces.forEach(function(p,i){p.setAttribute('d',shade[i]);});
  }

  function along(keys,x){
    if(x<=keys[0][0]) return keys[0][1];
    for(var k=1;k<keys.length;k++){
      if(x<=keys[k][0]){
        var a=keys[k-1], b=keys[k], span=b[0]-a[0];
        return span>0?a[1]+(b[1]-a[1])*(x-a[0])/span:b[1];
      }
    }
    return keys[keys.length-1][1];
  }

  function show(it){
    if(it.on) return;
    it.on=true;
    it.el.classList.add('is-in');
    if(it.slab){it.slab.top.classList.remove('j-off');it.slab.face.classList.remove('j-off');}
  }

  function update(){
    if(!geo) return;
    var vh=window.innerHeight, de=document.documentElement;
    var focus=vh*FOCUS-root.getBoundingClientRect().top;
    if(geo.still||window.pageYOffset+vh>=de.scrollHeight-2) focus=Infinity;

    roads.forEach(function(rd){
      var L=Math.max(0,Math.min(rd.total,along(rd.keys,focus)));
      if(Math.abs(L-rd.drawn)<.25) return;
      rd.drawn=L;
      draw(rd,L);
    });
    stops.forEach(function(s){
      if(s.bar) s.bar.g.classList.toggle('j-off',!(focus>=s.bar.end));
    });
    geo.items.forEach(function(it){if(it.y<=focus) show(it);});
  }

  /* Keyboard: anything that takes focus is shown, wherever the road is. */
  root.addEventListener('focusin',function(e){
    if(!geo) return;
    geo.items.forEach(function(it){if(it.el.contains(e.target)) show(it);});
  });

  var ticking=false;
  function onScroll(){
    if(ticking) return;
    ticking=true;
    requestAnimationFrame(function(){ticking=false;update();});
  }
  var queued=false;
  function relayout(){
    if(queued) return;
    queued=true;
    requestAnimationFrame(function(){queued=false;layout();});
  }

  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',relayout);
  window.addEventListener('load',relayout);
  if(window.ResizeObserver) new ResizeObserver(relayout).observe(root);
  if(document.fonts&&document.fonts.ready) document.fonts.ready.then(relayout);
  if(motion.addEventListener) motion.addEventListener('change',relayout);
  layout();
})();

/* =========================================================
   SYNC ILLUSTRATION
   Both sides edit the same price, then a sync has to keep one of them.
   An illustration of the flaw, not product footage.
   ========================================================= */
(function(){
  'use strict';
  var motion=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
  [].forEach.call(document.querySelectorAll('[data-sync]'),function(box){
    var btn=box.querySelector('.sync-btn'), a=box.querySelector('[data-a]'), b=box.querySelector('[data-b]');
    var out=box.querySelector('.sync-out');
    if(!btn||!a||!b||!out) return;
    var first=out.textContent, label=btn.textContent, timer=null, step=0;
    btn.hidden=false;
    function cell(v){return v.parentNode;}
    function reset(){
      clearTimeout(timer);step=0;
      a.textContent=b.textContent='$24,999';
      [a,b].forEach(function(v){cell(v).classList.remove('is-edit','is-lost','is-kept');});
      out.textContent=first;btn.textContent=label;btn.disabled=false;
    }
    btn.addEventListener('click',function(){
      if(step) return reset();
      step=1;btn.disabled=true;
      a.textContent='$22,500';b.textContent='$26,000';
      cell(a).classList.add('is-edit');cell(b).classList.add('is-edit');
      out.textContent='One person changes the price in Proposify. Someone else changes it in the sheet.';
      timer=setTimeout(function(){
        step=2;
        a.innerHTML='<s>$22,500</s> $26,000';
        cell(a).classList.remove('is-edit');cell(a).classList.add('is-lost');
        cell(b).classList.remove('is-edit');cell(b).classList.add('is-kept');
        out.textContent='The sync has to keep one. The other edit is overwritten, and nobody is told.';
        btn.textContent='Reset';btn.disabled=false;
      },motion.matches?0:1400);
    });
  });
})();
