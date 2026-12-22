/* =========================================================
   CASE STUDY WALK-THROUGH
   A walker goes through the phases of [data-home] as the reader
   scrolls, room by room through one floor plan. Each phase is a room:
   its walls appear as the reader arrives, and a door in its top wall,
   shut until the walker reaches it, is where the walker comes in. The walker enters by the front
   door above the first room and ends the walk in bed, below the
   results: it gets in, lies back on the pillow and the blanket goes over.
   A phase marked [data-locked] ends at two shut doors side by side:
   the walker tries the locked one first and pushes on it while the
   reader scrolls, then steps round to the other, which opens as it
   comes. Nothing moves unless the reader scrolls, so the work stays
   the focus.

   Route. Each phase leaves a lane between its heading and its content;
   the walker goes down it, then crosses the gap to the next lane on a
   long diagonal. The whole route is eased the way the boat's is, so
   every turn is a broad curve, and each doorway is cut where the
   eased route meets its wall.

   Motion. The same as the boat in js/case-water.js: the reader's
   scroll position sets where the walker is heading along the route; a
   critically damped spring carries it there. Its steps follow the
   distance walked, not the clock, and leave prints that fade.
   Scrolling back walks it back, facing the way it goes.

   With reduced motion the walker waits at the end, nothing moves and
   all content shows. Without this script the phases read as plain
   blocks.
   ========================================================= */
(function(){
  'use strict';
  var root=document.querySelector('[data-home]');
  if(!root||!document.createElementNS||!window.requestAnimationFrame) return;
  var phases=[].slice.call(root.querySelectorAll('.ph'));
  if(!phases.length) return;

  var NS='http://www.w3.org/2000/svg';
  var FOCUS=.62, LEAD=.12;
  var SPRING=8;          /* how firmly the walker is drawn toward the reader's place */
  var PRINT=2.6;         /* seconds a footprint lasts */
  var BANDS=4;
  var motion=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};

  var C={
    pTop:'#ECEBE6', pLine:'#C7C5BE', pFace:'#CDCBC4',
    wTop:'#E4E2DB', wFace:'#C5C3BC', swing:'#BEBCB4', leafTop:'#D6D2C9', leafFace:'#B3AEA4',
    mat:'#DDD3C6', matLine:'#C6BAA9',
    bedTop:'#D7CBBC', bedFace:'#B9A994', sheet:'#F6F3EE', pillow:'#FCFBF8', pillowLine:'#DDD5C9',
    blanketTop:'#D9C7B2', blanketFace:'#BDA88F', fold:'#EADFD1',
    shut:'#B5714F', print:'#9F9C94'
  };

  function el(tag,attrs,parent){
    var n=document.createElementNS(NS,tag);
    for(var k in attrs) n.setAttribute(k,attrs[k]);
    if(parent) parent.appendChild(n);
    return n;
  }
  function f(n){return Math.round(n*10)/10;}
  function px(v,fb){var n=parseFloat(v);return isNaN(n)?fb:n;}
  function poly(pts){return 'M'+pts.map(function(p){return f(p[0])+' '+f(p[1]);}).join('L')+'Z';}
  function setRect(r,x,y,w,h){
    r.setAttribute('x',f(x));r.setAttribute('y',f(y));
    r.setAttribute('width',f(Math.max(0,w)));r.setAttribute('height',f(Math.max(0,h)));
  }

  var svg=el('svg',{'class':'j-road j-home','aria-hidden':'true',focusable:'false'});
  var gPFace=el('g',{},svg), gPTop=el('g',{},svg), gFloor=el('g',{},svg), gTrail=el('g',{},svg),
      gWalls=el('g',{},svg), gWalker=el('g',{},svg), gCover=el('g',{'class':'j-cover'},svg);
  root.insertBefore(svg,root.firstChild);
  root.classList.add('has-home');

  /* Rooms: the wall along the top of each phase (with its doorway), the
     side walls down to the next one, and the door, shut until the walker
     comes to it. */
  var rooms=phases.map(function(){
    var g=el('g',{'class':'j-off'},gWalls);
    return {on:false,g:g,face:el('path',{fill:C.wFace},g),top:el('path',{fill:C.wTop},g),
      leafFace:el('path',{fill:C.leafFace},g),leafTop:el('path',{fill:C.leafTop},g),
      arc:el('path',{'class':'j-off',fill:'none',stroke:C.swing,'stroke-width':'1','stroke-linecap':'round'},gFloor)};
  });
  var mat=el('rect',{'class':'j-off',fill:C.mat},gFloor), matIn=el('rect',{'class':'j-off',fill:'none',stroke:C.matLine},gFloor);
  /* The bed at the end: a frame, the sheet, a pillow, and a blanket drawn
     over the walker once it's lying down. */
  var bed={face:el('rect',{'class':'j-off',fill:C.bedFace},gFloor),top:el('rect',{'class':'j-off',fill:C.bedTop},gFloor),
    sheet:el('rect',{'class':'j-off',fill:C.sheet},gFloor),
    pillow:el('rect',{'class':'j-off',fill:C.pillow,stroke:C.pillowLine,'stroke-width':'1'},gFloor),
    bFace:el('rect',{'class':'j-off',fill:C.blanketFace},gCover),bTop:el('rect',{'class':'j-off',fill:C.blanketTop},gCover),
    fold:el('rect',{'class':'j-off',fill:C.fold},gCover)};
  /* The locked door: a leaf shut in its doorway, which gives a little
     when the walker pushes on it. */
  var lockFace=el('path',{'class':'j-off',fill:'#A4664A'},gWalls), lockTop=el('path',{'class':'j-off',fill:'#C98A6A'},gWalls);
  var prints=[];
  for(var i=0;i<BANDS;i++) prints.push(el('path',{fill:C.print,opacity:[.3,.18,.09,.03][i]},gTrail));
  var shadow=el('path',{fill:'#1b1a17',opacity:'.08'},gWalker);
  var facets=[];
  for(i=0;i<44;i++) facets.push(el('path',{'stroke-linejoin':'round','stroke-linecap':'round'},gWalker));

  var stops=phases.map(function(p){
    var s={ph:p,head:p.querySelector('.ph-head'),plat:p.querySelector('.ph-plat'),locked:p.hasAttribute('data-locked')};
    if(s.plat) s.slab={face:el('rect',{fill:C.pFace},gPFace),top:el('rect',{fill:C.pTop,stroke:C.pLine},gPTop)};
    return s;
  });

  function arc(cx,cy,r,a0,a1,n){
    var out=[];
    for(var i=1;i<=n;i++){var a=a0+(a1-a0)*i/n;out.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}
    return out;
  }
  /* Resamples a polyline evenly and eases it with a moving average, so
     no join keeps a corner; the ends stay where they were. */
  function smooth(c,step,sig){
    var u=[c[0]], k, acc=0;
    for(k=1;k<c.length;k++){
      var a=c[k-1], b=c[k], dx=b[0]-a[0], dy=b[1]-a[1], L=Math.sqrt(dx*dx+dy*dy);
      if(L<1e-6) continue;
      var t=step-acc;
      while(t<=L){u.push([a[0]+dx*t/L,a[1]+dy*t/L]);t+=step;}
      acc=L-(t-step);
    }
    var last=c[c.length-1];
    if(Math.hypot(u[u.length-1][0]-last[0],u[u.length-1][1]-last[1])>1) u.push(last.slice());
    var n=u.length, R=Math.max(1,Math.round(sig*2.5/step)), w=[], ws=0;
    if(n<3) return u;
    for(k=-R;k<=R;k++){var g=Math.exp(-.5*Math.pow(k*step/sig,2));w.push(g);ws+=g;}
    function pt(i){
      if(i<0){i=Math.min(n-1,-i);return [2*u[0][0]-u[i][0],2*u[0][1]-u[i][1]];}
      if(i>=n){var j=Math.max(0,2*(n-1)-i);return [2*u[n-1][0]-u[j][0],2*u[n-1][1]-u[j][1]];}
      return u[i];
    }
    var out=[];
    for(var i=0;i<n;i++){
      var x=0,y=0;
      for(k=-R;k<=R;k++){var q=pt(i+k);x+=q[0]*w[k+R];y+=q[1]*w[k+R];}
      out.push([x/ws,y/ws]);
    }
    out[0]=u[0].slice();out[n-1]=u[n-1].slice();
    return out;
  }

  /* Walls are drawn like the platforms, seen from slightly above: a top
     face raised by H, and the face below the edge toward the reader. */
  function hWall(o,y,x0,x1,gaps,T,H){
    var a=x0, segs=[];
    gaps.slice().sort(function(p,q){return p[0]-q[0];}).forEach(function(g){
      if(g[0]>a) segs.push([a,Math.min(g[0],x1)]);
      a=Math.max(a,g[1]);
    });
    if(x1>a) segs.push([a,x1]);
    segs.forEach(function(s){
      o.top+=poly([[s[0],y-T/2-H],[s[1],y-T/2-H],[s[1],y+T/2-H],[s[0],y+T/2-H]]);
      o.face+=poly([[s[0],y+T/2-H],[s[1],y+T/2-H],[s[1],y+T/2],[s[0],y+T/2]]);
    });
  }
  function vWall(o,x,y0,y1,T,H){
    if(y1-y0<1) return;
    o.top+=poly([[x-T/2,y0-H],[x+T/2,y0-H],[x+T/2,y1-H],[x-T/2,y1-H]]);
    o.face+=poly([[x-T/2,y1-H],[x+T/2,y1-H],[x+T/2,y1],[x-T/2,y1]]);
  }

  /* ---------- layout ---------- */
  var geo=null;
  function layout(){
    var lr=root.getBoundingClientRect();
    var cs=getComputedStyle(root);
    var B=px(cs.getPropertyValue('--boat'),84);
    var RT=px(cs.getPropertyValue('--rt'),46);
    var D=px(cs.getPropertyValue('--d'),12);
    var laneW=px(cs.getPropertyValue('--lane'),0);
    var vh=window.innerHeight, wide=window.innerWidth>=900, still=!!motion.matches;

    function box(e){
      var r=e.getBoundingClientRect();
      return {x:r.left-lr.left,y:r.top-lr.top,w:r.width,h:r.height,b:r.bottom-lr.top,r:r.right-lr.left};
    }
    var p0=box(phases[0]), cl=p0.x, cw=p0.w;
    var items=[];
    function watch(e,y,s){items.push({el:e,y:y,slab:s||null});}

    /* Lanes: the middle of the gap between heading and content. */
    /* On a phone every phase is indented by the lane (--lane is a calc(),
       so it's measured from the layout rather than read). */
    if(!wide){
      var ind=stops.map(function(s){return box(s.plat||s.head).x-cl;}).filter(function(v){return v>4;});
      if(ind.length) laneW=Math.min.apply(null,ind);
    }
    var lanes=[];
    stops.forEach(function(s){
      if(!wide){lanes.push(cl+laneW/2);return;}
      var h=box(s.head);
      if(!s.plat){lanes.push(h.x>cl+cw/2?h.x-B*1.2:h.r+B*1.2);return;}
      var b=box(s.plat);
      lanes.push(h.x>b.r?(b.r+h.x)/2:(h.r+b.x)/2);
    });
    var tops=stops.map(function(s){return box(s.ph).y;});
    var bots=stops.map(function(s){return box(s.ph).b-px(getComputedStyle(s.ph).paddingBottom,0);});
    var lastI=stops.length-1;

    /* The plan: an outer wall either side of the content, and a wall
       across the top of every room, halfway between it and the room
       before. */
    var T=Math.max(3,B*.075), H=Math.max(5,D*.85), DW=Math.max(B*.95,30);
    var padX=wide?Math.min(56,Math.max(8,cl*.6)):Math.max(5,Math.min(12,cl-6));
    var xL=cl-padX, xR=cl+cw+padX;
    var wallY=tops.map(function(t,i){return i?(bots[i-1]+t)/2:t-Math.min(B*1.5,t*.42);});
    /* The bed sits below the last room's content, long side to the
       walker, clear of the outer walls; the pillow is at the end nearer
       the wall. The room's end wall runs below it. */
    var bL=B*1.05, bW=B*.66, bY=bots[lastI]+B*1.15;
    var bX=Math.max(xL+T+bL/2+B*.25,Math.min(xR-T-bL/2-B*.25,lanes[lastI]));
    var bA=bX<cl+cw/2?1:-1;          /* lying, the walker faces this way along the bed */
    var floorY=bY+bW/2+B*.5;

    /* The route: down each lane, then one long diagonal across the gap
       to the next lane. The whole route is eased afterwards, so the
       diagonals become broad S-bends, and each doorway is cut where the
       eased route crosses its wall. */
    var S=[lanes[0],wallY[0]-B*.62];
    var c=[S], cur=S.slice(), anchors=[{p:S,f:S[1]}], push=null, lock=null, hinge=[], U=B*1.1, cut=-1;
    function to(list){
      for(var i=0;i<list.length;i++) c.push(list[i]);
      cur=list[list.length-1].slice();
    }
    stops.forEach(function(s,i){
      var x=lanes[i], top=tops[i];
      if(i&&stops[i-1].locked){
        /* Two shut doors in this wall, side by side. The walker goes to
           the one on the side it comes from and pushes on it, then steps
           back and round to the other, which opens as it comes. */
        var xp=lanes[i-1], sd=xp<x-1?-1:1, xl=x+sd*DW*1.6, y0=bots[i-1];
        var yp=wallY[i]-T/2-U*.13, span=yp-y0;
        to([[xp,y0+Math.min(span*.4,B*.8)],[xl,yp-Math.min(span*.3,B*.6)],[xl,yp]]);
        push=[xl,yp];cut=c.length-1;
        to([[x,yp-Math.min(span*.5,B*.8)],[x,top]]);
        hinge.push(-sd);
        lock={x:xl,y:wallY[i],room:i,w:DW*.9};
      }
      else if(!i||Math.abs(x-lanes[i-1])<2){to([[x,top]]);hinge.push(1);}
      else{
        var x0=lanes[i-1], y1=bots[i-1], a=Math.min((top-y1)*.2,B*.8);
        to([[x0,y1+a],[x,top-a],[x,top]]);
        hinge.push(x0<x?1:-1);           /* the door folds back away from the side the walker comes from */
      }
      anchors.push({p:[x,top],f:top});
      to([[x,bots[i]]]);
      if(s.plat){
        var pb=box(s.plat);
        setRect(s.slab.top,pb.x+.5,pb.y+.5,pb.w-1,pb.h-1);
        setRect(s.slab.face,pb.x,pb.b,pb.w,D);
        watch(s.plat,pb.y,s.slab);
      }
      if(s.head){watch(s.head,box(s.head).y-vh*LEAD);}
    });
    /* Beside the bed, then into it. */
    var bedSide=[bX,bY-bW/2-B*.3];
    to([bedSide,[bX-bA*B*.05,bY]]);
    anchors.push({p:cur.slice(),f:bY});

    /* The whole route is resampled and eased with a wide moving average,
       as the boat's is, so no turn keeps a corner. Where the walker stops
       at the locked door the route is eased in two halves, so it still
       stops right against the door. */
    var step=Math.max(3,B*.05), SIG=B*(wide?.8:.6), pts;   /* a phone's rooms are shallower */
    if(cut>0) pts=smooth(c.slice(0,cut+1),step,SIG).concat(smooth(c.slice(cut),step,SIG).slice(1));
    else pts=smooth(c,step,SIG);

    /* Each doorway sits where the eased route crosses its wall. */
    var doorX=wallY.map(function(y,i){
      for(var k=1;k<pts.length;k++){
        var a=pts[k-1], b=pts[k];
        if(a[1]<y&&b[1]>=y) return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);
      }
      return lanes[i];
    });
    if(lock){
      /* Keep the two doors apart, whatever the easing did. */
      var dx=doorX[lock.room]-lock.x, min=lock.w/2+DW/2+T*2;
      if(Math.abs(dx)<min) doorX[lock.room]=lock.x+(dx<0?-1:1)*min;
    }

    /* Walls, doorways and their doors. Each door is hung on the jamb
       away from the side the walker comes from and opens back into the
       room. */
    rooms.forEach(function(r,i){
      r.extra=[];
      var o={top:'',face:''}, y=wallY[i], yN=i<lastI?wallY[i+1]:floorY, x=doorX[i];
      var gaps=[[x-DW/2,x+DW/2]];
      if(lock&&lock.room===i) gaps.push([lock.x-lock.w/2,lock.x+lock.w/2]);
      hWall(o,y,xL-T/2,xR+T/2,gaps,T,H);
      vWall(o,xL,y-T/2,yN+T/2,T,H);
      vWall(o,xR,y-T/2,yN+T/2,T,H);
      if(i===lastI) hWall(o,floorY,xL-T/2,xR+T/2,[],T,H);
      r.face.setAttribute('d',o.face);
      r.top.setAttribute('d',o.top);
      var hs=hinge[i], w=DW*.92;
      r.door={hx:x+hs*DW/2,y:y,w:w,dir:-hs,tw:T*.8,H:H};
      if(lock&&lock.room===i) r.extra=[lockFace,lockTop];
      items.push({room:r,y:y-vh*.3});
    });
    var mw=B*.84, mh=B*.56;
    setRect(mat,S[0]-mw/2,S[1]-mh/2,mw,mh);
    setRect(matIn,S[0]-mw/2+3,S[1]-mh/2+3,mw-6,mh-6);
    rooms[0].extra=(rooms[0].extra||[]).concat([mat,matIn]);
    /* The bed, drawn like the platforms: a top raised by bh over the face
       below it. The blanket runs from just under the walker's shoulders
       to the foot of the bed. */
    var fr=B*.05, bh=Math.max(3,B*.08), bt=Math.max(2,B*.04);
    var x0=bX-bL/2-fr, y0=bY-bW/2-fr;
    setRect(bed.top,x0,y0-bh,bL+fr*2,bW+fr*2);
    setRect(bed.face,x0,y0-bh+bW+fr*2,bL+fr*2,bh);
    setRect(bed.sheet,bX-bL/2,bY-bW/2-bh,bL,bW);
    var pw=B*.2, ph=bW*.74, pxl=bA>0?bX-bL/2+B*.04:bX+bL/2-B*.04-pw;
    setRect(bed.pillow,pxl,bY-ph/2-bh,pw,ph);
    bed.pillow.setAttribute('rx',f(B*.04));
    var ka=bX-bA*B*.27, kb=bX+bA*(bL/2+fr*.5), kl=Math.min(ka,kb), kw=Math.abs(kb-ka), ky=bY-bW/2-fr*.6-bh-bt;
    setRect(bed.bTop,kl,ky,kw,bW+fr*1.2);
    setRect(bed.bFace,kl,ky+bW+fr*1.2,kw,bt+bh*.6);
    var fw=B*.07;
    setRect(bed.fold,bA>0?kl:kl+kw-fw,ky,fw,bW+fr*1.2);
    var bedEls=[bed.face,bed.top,bed.sheet,bed.pillow,bed.bFace,bed.bTop,bed.fold];
    if(stops[lastI].slab) stops[lastI].slab.extra=bedEls;
    else rooms[lastI].extra=rooms[lastI].extra.concat(bedEls);

    var cum=[0];
    for(var k=1;k<pts.length;k++){
      var dx=pts[k][0]-pts[k-1][0], dy=pts[k][1]-pts[k-1][1];
      cum.push(cum[k-1]+Math.sqrt(dx*dx+dy*dy));
    }
    function nearest(p,from){
      var best=from||0, bd=Infinity;
      for(var k=from||0;k<pts.length;k++){
        var dx=pts[k][0]-p[0], dy=pts[k][1]-p[1], dd=dx*dx+dy*dy;
        if(dd<bd){bd=dd;best=k;}
      }
      return best;
    }

    /* Scroll cost of each stretch: going down costs its drop; going
       across or back up costs part of its length; the locked door holds
       the walker while it pushes. */
    var cost=[0], apexK=push?nearest(push):-1, HOLD=vh*.32, hold=null;
    for(k=1;k<pts.length;k++){
      var ddx=pts[k][0]-pts[k-1][0], ddy=pts[k][1]-pts[k-1][1];
      var cc=(ddy>0?ddy:0)+.6*Math.abs(ddx)+(ddy<0?.6*-ddy:0);
      if(k===apexK) cc+=HOLD;
      cost.push(cost[k-1]+cc);
    }
    var ak=[], from=0;
    anchors.forEach(function(a){var kk=nearest(a.p,from);ak.push({k:kk,f:a.f});from=kk;});
    var keys=[];
    for(var j=0;j<ak.length-1;j++){
      var A=ak[j], Bk=ak[j+1], span=(cost[Bk.k]-cost[A.k])||1;
      var f0=A.f, f1=Math.max(Bk.f,A.f+1);
      for(k=A.k;k<=Bk.k;k++){
        var fk=f0+(cost[k]-cost[A.k])/span*(f1-f0);
        if(k===apexK){hold=[fk-(HOLD/span)*(f1-f0),fk];keys.push([hold[0],cum[k]]);}
        keys.push([fk,cum[k]]);
      }
    }

    /* Each door swings open over the walker's last stretch toward it
       and is fully open a step before it gets there. The front door
       opens as it steps off the mat; the one beside the locked door
       only once it gives up on that one. */
    var dFrom=0;
    rooms.forEach(function(r,i){
      var d=r.door, dk=nearest([doorX[i],wallY[i]],dFrom);
      dFrom=dk;
      d.L1=cum[dk]-B*.55;
      if(!i){d.L0=0;d.L1=Math.max(1,cum[dk]-B*.2);}
      else if(lock&&lock.room===i) d.L0=cum[apexK]+B*.15;
      else d.L0=d.L1-B*1.3;
      d.L1=Math.max(d.L0+1,d.L1);
    });

    /* Getting into bed takes the last stretch of the route. */
    var bedL0=Math.min(cum[nearest(bedSide,Math.max(0,apexK))],cum[cum.length-1]-1);

    root.classList.toggle('is-live',!still);
    items.forEach(function(it){
      it.on=still||(it.room?it.room.on:it.el.classList.contains('is-in'));
      if(it.slab) slabOn(it.slab,it.on);
      if(it.room) roomOn(it.room,it.on);
    });
    var first=!geo;
    geo={B:B,still:still,pts:pts,cum:cum,total:cum[cum.length-1],keys:keys,items:items,
      hold:hold,pushL:apexK>=0?cum[apexK]:-1,lock:lock?{a:lock.x-lock.w/2,b:lock.x+lock.w/2,y:lock.y,T:T,H:H}:null,
      bed:{L0:bedL0,ang:bA>0?0:Math.PI,h:bh+bt*.3}};
    drawLock(0);
    gTrail.style.display=still?'none':'';
    steps.length=0;
    target();
    if(first||still) pos=tgt;
    pos=Math.min(pos,geo.total);
    if(first||still) ang=heading(pos);
    drawWalker(pos);
    drawDoors(pos);
    kick();
  }

  /* ---------- route lookups ---------- */
  function at(L){
    var g=geo, lo=1, hi=g.pts.length-1;
    L=Math.max(0,Math.min(g.total,L));
    while(lo<hi){var mid=(lo+hi)>>1;if(g.cum[mid]<L) lo=mid+1;else hi=mid;}
    var a=g.pts[lo-1], b=g.pts[lo], seg=(g.cum[lo]-g.cum[lo-1])||1, t=(L-g.cum[lo-1])/seg;
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  }
  function heading(L){
    var a=at(L-10), b=at(L+10), dx=b[0]-a[0], dy=b[1]-a[1];
    if(Math.abs(dx)+Math.abs(dy)<.01) return Math.PI/2;
    return Math.atan2(dy,dx);
  }
  function along(keys,x){
    if(!keys.length) return 0;
    if(x<=keys[0][0]) return keys[0][1];
    for(var k=1;k<keys.length;k++){
      if(x<=keys[k][0]){
        var a=keys[k-1], b=keys[k], sp=b[0]-a[0];
        return sp>0?a[1]+(b[1]-a[1])*(x-a[0])/sp:b[1];
      }
    }
    return keys[keys.length-1][1];
  }

  /* ---------- the walker ----------
     A low-poly figure, modelled in three dimensions and drawn the way
     the platforms are: seen from above and slightly south. Shoulders
     taper to the hips, the head wears a cap whose peak shows which way
     it faces, and arms and feet swing with each step. Each facet is lit
     flat from the upper left. Lengths are in walker units: x forward,
     y to the right, z up. */
  function ring(rx,ry,ox,oy,n){
    var out=[];
    for(var k=0;k<n;k++){var a=(k+.5)/n*Math.PI*2;out.push([ox+Math.cos(a)*rx,oy+Math.sin(a)*ry]);}
    return out;
  }
  var HIP=ring(.075,.125,0,0,10), SHO=ring(.09,.18,0,0,10);
  var HEAD0=ring(.064,.066,.01,0,8), HEADM=ring(.062,.064,.01,0,8), HEAD1=ring(.05,.052,.006,0,8);
  var PEAK=[[.04,-.05],[.1,-.042],[.118,0],[.1,.042],[.04,.05]];
  var ARM=ring(.03,.026,0,0,6), FOOT=ring(.052,.028,0,0,6), PR=ring(.05,.026,0,0,6);
  var ZS=.68;            /* heights are squashed a little, so the figure reads from above */
  var COL={coat:[184,112,82],arm:[170,102,75],skin:[222,190,164],cap:[74,84,90],foot:[70,67,62]};
  var LIGHT=(function(){var v=[-.5,-.62,1],m=Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);return v.map(function(c){return c/m;});})();
  var pose={x:0,y:0,a:0};
  function drawWalker(L){
    var g=geo, U=g.B*1.1, p=at(L);
    var a=g.still||ang===null?heading(L):ang;
    /* At the bed it turns to lie along it, then lies back: the figure
       tips over on its feet until its back is on the sheet, head on the
       pillow behind it. */
    var lie=g.still?1:Math.max(0,Math.min(1,(L-g.bed.L0)/(g.total-g.bed.L0)));
    lie=lie*lie*(3-2*lie);
    if(lie>0){var dA=g.bed.ang-a;dA=Math.atan2(Math.sin(dA),Math.cos(dA));a+=dA*Math.min(1,lie*1.6);}
    /* It turns and steps in first, and only lies back once it's over the sheet. */
    var tip=Math.max(0,Math.min(1,(lie-.35)/.65));tip=tip*tip*(3-2*tip);
    var co=Math.cos(a), si=Math.sin(a), tc=Math.cos(tip*Math.PI/2), ts=Math.sin(tip*Math.PI/2);
    var ln=g.still?0:lean, ox=p[0]+co*ln*U*.03, oy=p[1]+si*ln*U*.03;   /* leans into a push */
    pose.x=ox;pose.y=oy;pose.a=a;
    var amp=g.still?0:gait*(1-lie), sw=Math.sin(phi), bob=Math.abs(sw)*.01*amp;
    function P(q,z,dx,dy,lift){
      var x=(q[0]+(dx||0))*U, y=(q[1]+(dy||0))*U, zz=(z+(lift===false?0:bob))*U;
      var xr=x*tc-zz*ts, zr=x*ts+zz*tc+U*.1*ts;
      return [ox+xr*co-y*si,oy+xr*si+y*co,zr*ZS+tip*g.bed.h];
    }
    function scr(v){return [v[0],v[1]-v[2]];}
    var list=[];
    function face(pts,col,cx,cy,cz){
      var A=pts[0], Bv=pts[1], Cv=pts[2];
      var ux=Bv[0]-A[0], uy=Bv[1]-A[1], uz=Bv[2]-A[2], vx=Cv[0]-A[0], vy=Cv[1]-A[1], vz=Cv[2]-A[2];
      var n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx], m=Math.sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2])||1;
      n=[n[0]/m,n[1]/m,n[2]/m];
      var mx=0,my=0,mz=0;pts.forEach(function(q){mx+=q[0];my+=q[1];mz+=q[2];});
      mx/=pts.length;my/=pts.length;mz/=pts.length;
      if(n[0]*(mx-cx)+n[1]*(my-cy)+n[2]*(mz-cz)<0) n=[-n[0],-n[1],-n[2]];
      if(n[1]+n[2]<=.01) return;                      /* faces away from the viewer */
      var lum=.64+.42*Math.max(0,n[0]*LIGHT[0]+n[1]*LIGHT[1]+n[2]*LIGHT[2]);
      list.push({d:poly(pts.map(scr)),fill:'rgb('+col.map(function(c){return Math.min(255,Math.round(c*lum));}).join(',')+')'});
    }
    function prism(lo,hi,z0,z1,col,dx,dy,tilt){
      var L0=lo.map(function(q){return P(q,z0,dx,dy);}), L1=hi.map(function(q){return P(q,z1,(dx||0)+(tilt||0),dy);});
      var ctr=P([0,0],(z0+z1)/2,dx,dy);
      for(var k=0;k<L0.length;k++){
        var j=(k+1)%L0.length;
        face([L0[k],L0[j],L1[j],L1[k]],col,ctr[0],ctr[1],ctr[2]);
      }
      face(L1,col,ctr[0],ctr[1],-1e3);
    }
    var stride=sw*.11*amp;
    [1,-1].forEach(function(side){
      /* Pushing, one foot braces behind. */
      face(FOOT.map(function(q){return P(q,0,side*stride+(side>0?-.07:.02)*ln,side*.06,false);}),COL.foot,ox,oy,-1e3);
    });
    /* Pushing, the shoulders and head go forward and both arms reach
       ahead to the door. */
    prism(HIP,SHO,.03,.26,COL.coat,0,0,ln*.09);
    [1,-1].forEach(function(side){
      var arm=ln>.02?ring(.03+ln*.075,.026,0,0,6):ARM;
      prism(arm,arm,.12+ln*.05,.245,COL.arm,-side*stride*.45+ln*.17,side*(.19-ln*.06),ln*.03);
    });
    prism(HEAD0,HEADM,.26,.325,COL.skin,ln*.11);
    prism(HEADM,HEAD1,.325,.37,COL.cap,ln*.11);
    face(PEAK.map(function(q){return P(q,.33,ln*.11);}),COL.cap,ox,oy,-1e3);
    facets.forEach(function(e,i){
      var q=list[i];
      if(!q){e.setAttribute('d','');return;}
      e.setAttribute('d',q.d);e.setAttribute('fill',q.fill);e.setAttribute('stroke',q.fill);e.setAttribute('stroke-width',f(U*.03));
    });
    shadow.setAttribute('d',poly(ring(.11,.2,0,0,10).map(function(q){var v=P(q,0,0,0,false);return [v[0]+U*.04,v[1]+U*.06];})));
    shadow.setAttribute('opacity',(.08*(1-lie)).toFixed(3));
    var cv=Math.max(0,Math.min(1,(tip-.6)/.4));
    gCover.setAttribute('opacity',(cv*cv*(3-2*cv)).toFixed(3));
  }

  /* ---------- footprints ----------
     Each step leaves a print under the foot that landed; prints fade
     as they age, so a walker who has stopped leaves nothing behind. */
  var steps=[], lastStep=null;
  function drawPrints(now){
    var U=geo.B*1.1, k=Math.floor(phi/Math.PI);
    if(moving&&gait>.25&&k!==lastStep){
      var side=k%2?1:-1;
      steps.push({x:pose.x-Math.sin(pose.a)*side*.06*U,y:pose.y+Math.cos(pose.a)*side*.06*U,a:pose.a,t:now});
    }
    lastStep=k;
    while(steps.length&&now-steps[0].t>PRINT*1000) steps.shift();
    var bk=['','','',''];
    steps.forEach(function(s){
      var bi=Math.min(BANDS-1,Math.floor((now-s.t)/1000/PRINT*BANDS)), co=Math.cos(s.a), si=Math.sin(s.a);
      bk[bi]+=poly(PR.map(function(q){return [s.x+(q[0]*co-q[1]*si)*U,s.y+(q[0]*si+q[1]*co)*U];}));
    });
    prints.forEach(function(e,i){e.setAttribute('d',bk[i]);});
  }

  /* The locked door, bowed away from the walker as it pushes. */
  function drawLock(ln){
    var L=geo&&geo.lock;
    if(!L){lockTop.setAttribute('d','');lockFace.setAttribute('d','');return;}
    var n=8, tw=L.T*.8, bw=ln*geo.B*.1, a=[], b=[], c=[];
    for(var i=0;i<=n;i++){
      var t=i/n, x=L.a+(L.b-L.a)*t, dy=bw*Math.sin(Math.PI*t);
      a.push([x,L.y-tw/2-L.H+dy]);b.push([x,L.y+tw/2-L.H+dy]);c.push([x,L.y+tw/2+dy]);
    }
    lockTop.setAttribute('d',poly(a.concat(b.slice().reverse())));
    lockFace.setAttribute('d',poly(b.concat(c.slice().reverse())));
  }

  /* The doors: each a leaf turning on its hinge from shut (across the
     doorway) to open (back into the room), with its swing traced on the
     floor behind it. Drawn like the walls: a top face raised by H over
     the face below it. Opening follows where the walker is, so
     scrolling back shuts each one again behind it. */
  function hull(p){
    p=p.slice().sort(function(a,b){return a[0]-b[0]||a[1]-b[1];});
    function cr(o,a,b){return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);}
    var lo=[], up=[], i;
    for(i=0;i<p.length;i++){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p[i])<=0) lo.pop();lo.push(p[i]);}
    for(i=p.length-1;i>=0;i--){while(up.length>1&&cr(up[up.length-2],up[up.length-1],p[i])<=0) up.pop();up.push(p[i]);}
    return lo.slice(0,-1).concat(up.slice(0,-1));
  }
  function drawDoors(L){
    if(geo) rooms.forEach(function(r){drawDoor(r,L);});
  }
  function drawDoor(r,L){
    var d=r.door;
    var o=geo.still?1:Math.max(0,Math.min(1,(L-d.L0)/(d.L1-d.L0)));
    if(d.o===o) return;
    d.o=o;
    o=o*o*(3-2*o);
    var a0=d.dir>0?0:Math.PI, a=a0+(Math.PI/2-a0)*o, vx=Math.cos(a), vy=Math.sin(a);
    var nx=-vy*d.tw/2, ny=vx*d.tw/2, tx=d.hx+vx*d.w, ty=d.y+vy*d.w;
    var g=[[d.hx+nx,d.y+ny],[tx+nx,ty+ny],[tx-nx,ty-ny],[d.hx-nx,d.y-ny]];
    var t=g.map(function(p){return [p[0],p[1]-d.H];});
    r.leafFace.setAttribute('d',poly(hull(g.concat(t))));
    r.leafTop.setAttribute('d',poly(t));
    r.arc.setAttribute('d',o>.02?'M'+f(tx)+' '+f(ty)+arc(d.hx,d.y,d.w,a,a0,16).map(function(p){return 'L'+f(p[0])+' '+f(p[1]);}).join(''):'');
  }

  /* ---------- the loop ----------
     Runs only while the walker is moving or its prints are fading. */
  var back=false, flip=0, gait=0, phi=0, tgt=0, pos=0, vel=0, ang=null, moving=false, pushT=0, pushV=0, lean=0;
  var running=false, lastT=0;
  function kick(){
    if(running||!geo||geo.still) return;
    running=true;lastT=performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now){
    var g=geo;
    if(!g||g.still){running=false;return;}
    var dt=Math.min(.05,Math.max(0,(now-lastT)/1000));lastT=now;
    var n=Math.max(1,Math.ceil(dt/.012)), h=dt/n, p0=pos;
    for(var q=0;q<n;q++){vel+=(SPRING*SPRING*(tgt-pos)-2*SPRING*vel)*h;pos+=vel*h;}
    if(pos<0){pos=0;vel=0;}
    if(pos>g.total){pos=g.total;vel=0;}
    if(Math.abs(tgt-pos)<.05&&Math.abs(vel)<.5){pos=tgt;vel=0;}
    moving=Math.abs(vel)>2;
    /* The stride follows the distance walked; it settles to standing
       once the walker stops. */
    phi+=Math.abs(pos-p0)/(g.B*1.1*.32)*Math.PI*.5;
    gait+=(Math.min(1,Math.abs(vel)/120)-gait)*(1-Math.exp(-dt/.25));
    if(gait<.01&&!moving) gait=0;
    /* Walking back, the walker turns round and faces the way it goes. */
    if(vel<-25) back=true; else if(vel>25) back=false;
    flip+=((back?Math.PI:0)-flip)*(1-Math.exp(-dt/.22));
    ang=heading(pos+(back?-1:1)*g.B*.15)+flip;
    /* At the locked door the walker faces it, and leans in as the
       reader scrolls through the push. */
    pushV+=(pushT-pushV)*(1-Math.exp(-dt/.12));
    var near=g.pushL<0?0:Math.max(0,1-Math.abs(pos-g.pushL)/(g.B*.35));
    if(near>0){var da=Math.PI/2-ang;da=Math.atan2(Math.sin(da),Math.cos(da));ang+=da*near;}
    lean=pushV*near;

    drawWalker(pos);
    drawPrints(now);
    drawLock(lean);
    drawDoors(pos);

    var turning=Math.abs(flip-(back?Math.PI:0))>.005;
    if(!turning) flip=back?Math.PI:0;
    if(moving||turning||steps.length||gait>.01||Math.abs(pushT-pushV)>.003) requestAnimationFrame(frame);
    else running=false;
  }

  /* ---------- reveal ---------- */
  function slabOn(sl,on){
    [sl.top,sl.face].concat(sl.extra||[]).forEach(function(e){e.classList.toggle('j-off',!on);});
  }
  function roomOn(r,on){
    r.on=on;
    [r.g,r.arc].concat(r.extra||[]).forEach(function(e){e.classList.toggle('j-off',!on);});
  }
  function show(it){
    if(it.on) return;
    it.on=true;
    if(it.room){roomOn(it.room,true);return;}
    it.el.classList.add('is-in');
    if(it.slab) slabOn(it.slab,true);
  }

  function target(){
    var g=geo, vh=window.innerHeight, de=document.documentElement;
    var focus=vh*FOCUS-root.getBoundingClientRect().top;
    if(g.still||window.pageYOffset+vh>=de.scrollHeight-2) focus=Infinity;
    tgt=g.still?g.total:Math.max(0,Math.min(g.total,along(g.keys,focus)));
    /* A jump (a link to a phase, or a long drag) moves the walker there
       rather than walking the whole way. */
    if(Math.abs(tgt-pos)>vh*1.6){pos=tgt;vel=0;back=false;flip=0;steps.length=0;}
    /* Inside the hold the reader's scroll is the push: two shoves, eased
       in and out. */
    pushT=0;
    if(g.hold&&focus>g.hold[0]&&focus<g.hold[1]){
      var u=(focus-g.hold[0])/(g.hold[1]-g.hold[0]);
      pushT=Math.sin(Math.PI*u)*(.4+.6*Math.abs(Math.sin(Math.PI*2*u)));
    }
    g.items.forEach(function(it){if(it.y<=focus) show(it);});
  }
  function update(){if(!geo) return;target();kick();}

  root.addEventListener('focusin',function(e){
    if(!geo) return;
    geo.items.forEach(function(it){if(it.el&&it.el.contains(e.target)) show(it);});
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
