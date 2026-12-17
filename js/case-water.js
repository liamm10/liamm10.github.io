/* =========================================================
   CASE STUDY CROSSING
   A boat crosses open water through the phases of [data-water] as the
   reader scrolls. The water itself is never drawn: only what happens
   on it shows: the boat, the wake it leaves (which spreads and fades
   like a real one), the docks it leaves from and ties up at, the
   platforms it passes and rocks at a dead end. It stays quiet: nothing
   moves unless the reader scrolls, so the work stays the focus.

   Route. Each phase leaves a channel between its heading and its
   content; the boat sails down it, then crosses to the next phase's
   channel in one long, easy curve. A
   phase with a .ph-dead turns off toward rocks, comes about before them
   and rejoins its channel; the explanation sits inside that turn.

   Motion. The reader's scroll position (a line at FOCUS of the
   viewport) sets where the boat is heading along the route. The boat
   doesn't lock to it: it gathers way and slows like a boat, its bow
   leads into bends, and it rocks a little while under way, settling
   still once it stops. The boat
   reaches each channel as the reader does. Content that has appeared
   stays; scrolling back sails the boat back.

   With reduced motion the boat waits at the end, nothing moves and
   all content shows. Without this script the phases read as plain
   blocks.

   Geometry uses the same flat slabs as the case-path road, seen from
   slightly above: a top face, and front faces below the edges that
   face the reader.
   ========================================================= */
(function(){
  'use strict';
  var root=document.querySelector('[data-water]');
  if(!root||!document.createElementNS||!window.requestAnimationFrame) return;
  var phases=[].slice.call(root.querySelectorAll('.ph'));
  if(!phases.length) return;

  var NS='http://www.w3.org/2000/svg';
  var FOCUS=.62, LEAD=.12;
  var SPRING=8;          /* how firmly the boat is drawn toward the reader's place: settles in about 0.6s */
  var WAKE=3.4;          /* seconds a stretch of wake lasts */
  var motion=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};

  var C={
    pTop:'#ECEBE6', pLine:'#C7C5BE', pFace:'#CDCBC4',
    wake:'#A8A69E', foam:'#FFFFFF', ring:'#B3B1A9',
    rim:'#3C5560', deck:'#EAE8E1', well:'#CFCDC6', roof:'#FAF9F6', glass:'#3A4A52',
    hi:'#FFFFFF', lo:'#D3D1C9',
    dTop:'#E7E0D3', dFace:'#C6BBA8', seam:'#D3C9B7', post:'#8C8373'
  };
  /* Flat shades for faces, lit from the upper left: index 0 faces
     down-left, 2 straight down, 4 down-right. */
  function shades(base,spread){
    return [-2,-1,0,1,2].map(function(k){
      var d=k<0?spread*.55*-k:-spread*.45*k;
      return 'rgb('+base.map(function(v){return Math.round(v+d);}).join(',')+')';
    });
  }
  var BUOY=shades([172,82,50],30), ROCK=shades([150,148,141],28);

  function el(tag,attrs,parent){
    var n=document.createElementNS(NS,tag);
    for(var k in attrs) n.setAttribute(k,attrs[k]);
    if(parent) parent.appendChild(n);
    return n;
  }
  function f(n){return Math.round(n*10)/10;}
  function px(v,fb){var n=parseFloat(v);return isNaN(n)?fb:n;}
  function poly(pts){return 'M'+pts.map(function(p){return f(p[0])+' '+f(p[1]);}).join('L')+'Z';}
  function line(pts){return 'M'+pts.map(function(p){return f(p[0])+' '+f(p[1]);}).join('L');}
  function lifted(pl,h){return pl.map(function(p){return [p[0],p[1]-h];});}

  var svg=el('svg',{'class':'j-road j-water','aria-hidden':'true',focusable:'false'});
  var gPFace=el('g',{},svg), gPTop=el('g',{},svg), gWake=el('g',{},svg),
      gDock=el('g',{},svg), gRock=el('g',{'class':'j-rocks j-off'},svg), gBoat=el('g',{},svg);
  root.insertBefore(svg,root.firstChild);
  svg.appendChild(gBoat);
  root.classList.add('has-water');

  /* Wake: two spreading arms and the churned water between them, each
     in four bands from fresh to nearly gone. */
  var BANDS=4;
  var foam=[], arms=[];
  for(var i=0;i<BANDS;i++){
    foam.push(el('path',{fill:'none',stroke:C.foam,'stroke-linecap':'round','stroke-linejoin':'round'},gWake));
  }
  for(i=0;i<BANDS;i++){
    arms.push(el('path',{fill:'none',stroke:C.wake,'stroke-width':'1.3','stroke-linecap':'round','stroke-linejoin':'round',opacity:[.36,.22,.11,.04][i]},gWake));
  }
  var shadow=el('path',{fill:'#1b1a17',opacity:'.07'},gBoat);
  var wash=el('path',{fill:C.foam,opacity:'.9'},gBoat);
  var facets=[];
  for(i=0;i<28;i++) facets.push(el('path',{'stroke-linejoin':'round','stroke-linecap':'round'},gBoat));

  /* Docks: where the boat sets out and where it ties up. */
  dockEls.all=function(d){return [d.top,d.face,d.seams].concat(d.posts);};
  function dockEls(){
    var d={posts:[]};
    for(var k=0;k<8;k++) d.posts.push(el('rect',{fill:C.post},gDock));
    d.face=el('rect',{fill:C.dFace},gDock);
    d.top=el('rect',{fill:C.dTop},gDock);
    d.seams=el('path',{fill:'none',stroke:C.seam,'stroke-width':'1'},gDock);
    return d;
  }
  var rockF=ROCK.map(function(c){return el('path',{fill:c},gRock);});
  var rockTop=el('path',{fill:'#D3D1CA'},gRock);
  /* A hazard buoy off the rocks: the warning the reader sees before
     the explanation, as the barrier is on the road. */
  var buoyF=BUOY.map(function(c){return el('path',{fill:c},gRock);});
  var buoyTop=el('path',{fill:'#D9875F'},gRock);
  var buoyMast=el('path',{fill:'#3A3936'},gRock);
  var buoyMark=el('path',{fill:'#B5532F'},gRock);
  var dockA=dockEls(), dockZ=dockEls();

  var stops=phases.map(function(p){
    var s={ph:p,head:p.querySelector('.ph-head'),plat:p.querySelector('.ph-plat'),dead:p.querySelector('.ph-dead')};
    if(s.plat) s.slab={face:el('rect',{fill:C.pFace},gPFace),top:el('rect',{fill:C.pTop,stroke:C.pLine},gPTop)};
    return s;
  });

  function setRect(r,x,y,w,h){
    r.setAttribute('x',f(x));r.setAttribute('y',f(y));
    r.setAttribute('width',f(Math.max(0,w)));r.setAttribute('height',f(Math.max(0,h)));
  }

  /* Rounds every corner of a polyline to radius R, as short facets. */
  function fillet(c,R){
    var out=[c[0]];
    for(var k=1;k<c.length-1;k++){
      var p=c[k], a=c[k-1], b=c[k+1];
      var ux=p[0]-a[0], uy=p[1]-a[1], lu=Math.sqrt(ux*ux+uy*uy)||1;
      var vx=b[0]-p[0], vy=b[1]-p[1], lv=Math.sqrt(vx*vx+vy*vy)||1;
      ux/=lu;uy/=lu;vx/=lv;vy/=lv;
      var cr=ux*vy-uy*vx;
      if(Math.abs(cr)<1e-6){out.push(p);continue;}
      var th=Math.acos(Math.max(-1,Math.min(1,ux*vx+uy*vy))), tn=Math.tan(th/2);
      var t=Math.min(R*tn,lu/2,lv/2), r=t/tn, sg=cr>0?1:-1;
      var t1=[p[0]-ux*t,p[1]-uy*t], cx=t1[0]-uy*r*sg, cy=t1[1]+ux*r*sg;
      var a1=Math.atan2(t1[1]-cy,t1[0]-cx), n=Math.max(2,Math.ceil(th/(Math.PI/2)*10));
      for(var i=0;i<=n;i++){var an=a1+sg*th*i/n;out.push([cx+r*Math.cos(an),cy+r*Math.sin(an)]);}
    }
    out.push(c[c.length-1]);
    return out;
  }
  function arc(cx,cy,r,a0,a1,n){
    var out=[];
    for(var i=1;i<=n;i++){var a=a0+(a1-a0)*i/n;out.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}
    return out;
  }

  /* Front faces of a raised plan polygon (convex), bucketed by shade. */
  function faces(pl,h,lift,buckets){
    var cx=0,cy=0;pl.forEach(function(p){cx+=p[0];cy+=p[1];});cx/=pl.length;cy/=pl.length;
    for(var i=0;i<pl.length;i++){
      var a=pl[i], b=pl[(i+1)%pl.length];
      var ex=b[0]-a[0], ey=b[1]-a[1], m=Math.sqrt(ex*ex+ey*ey)||1;
      var nx=ey/m, ny=-ex/m;
      if(nx*((a[0]+b[0])/2-cx)+ny*((a[1]+b[1])/2-cy)<0){nx=-nx;ny=-ny;}
      if(ny<.04) continue;
      var deg=Math.atan2(nx,ny)*180/Math.PI;
      var k=Math.max(0,Math.min(4,Math.round(deg/36)+2));
      buckets[k]+=poly([[a[0],a[1]-lift-h],[b[0],b[1]-lift-h],[b[0],b[1]-lift],[a[0],a[1]-lift]]);
    }
  }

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

    /* Channels: the middle of the gap between heading and content, and
       how far the boat may wander from it without nearing either. */
    var beam=B*.44, lanes=[], room=[];
    stops.forEach(function(s){
      if(!wide){lanes.push(cl+laneW/2);room.push(Math.max(0,Math.min(5,(laneW-beam)/2-6)));return;}
      var h=box(s.head), b=box(s.plat||s.dead), kind=s.ph.getAttribute('data-lane')||'m';
      var g=h.x>b.r?h.x-b.r:b.x-h.r;
      lanes.push(kind==='l'?(cl+Math.min(h.x,b.x))/2:kind==='r'?(Math.max(h.r,b.r)+cl+cw)/2:h.x>b.r?(b.r+h.x)/2:(h.r+b.x)/2);
      room.push(Math.max(0,Math.min(14,(g-beam)/2-10)));
    });
    var tops=stops.map(function(s){return box(s.ph).y;});
    var bots=stops.map(function(s){return box(s.ph).b-px(getComputedStyle(s.ph).paddingBottom,0);});

    /* The route is drawn the way it is sailed: a long S-curve across the
       open water between phases, a gentle wander down each channel, and
       wide turns into and out of the dead end. Every join meets at the
       same heading, so the boat never pivots on a corner. Anchors are
       the points the boat reaches as the reader does. */
    var yS=Math.max(B*1.7,tops[0]*.5);
    var S=[wide?lanes[0]-B*1.4:lanes[0],yS];
    var wd=B*.42, dd=Math.max(5,D*.7);
    var c=[S], cur=S.slice(), anchors=[{p:S,f:yS}], apex=null, fork=null, rocks=null, buoy=null;
    function sail(x1,y1,wander){
      var x0=cur[0], y0=cur[1], h=y1-y0;
      if(h<1){c.push([x1,y1]);cur=[x1,y1];return;}
      var n=Math.max(6,Math.ceil(Math.sqrt((x1-x0)*(x1-x0)+h*h)/8));
      var waves=Math.max(1,Math.round(h/420));
      for(var i=1;i<=n;i++){
        /* Smootherstep and a sin² window: heading and curvature both
           flow continuously into the next stretch. */
        var t=i/n, e=t*t*t*(t*(t*6-15)+10), w=Math.sin(Math.PI*t);
        c.push([x0+(x1-x0)*e+(wander||0)*Math.sin(waves*Math.PI*t)*w*w,y0+h*t]);
      }
      cur=[x1,y1];
    }
    function pier(d,x0,x1,y0,w,h){
      setRect(d.top,x0,y0,x1-x0,w);
      setRect(d.face,x0,y0+w,x1-x0,h);
      var sm='', step=Math.max(6,B*.13);
      for(var x=x0+step;x<x1-2;x+=step) sm+='M'+f(x)+' '+f(y0+1)+'L'+f(x)+' '+f(y0+w-1);
      d.seams.setAttribute('d',sm);
      var pw=Math.max(3,B*.07), n=Math.min(d.posts.length,Math.max(2,Math.round((x1-x0)/(B*.8))+1));
      d.posts.forEach(function(r,k){
        if(k>=n){setRect(r,0,0,0,0);return;}
        var x=x0+pw*.8+(x1-x0-pw*1.6)*(n>1?k/(n-1):0);
        setRect(r,x-pw/2,y0+w+h-1,pw,h*1.3);
      });
    }
    function bend(list,R){
      var q=fillet([cur].concat(list),R);
      for(var i=1;i<q.length;i++) c.push(q[i]);
      cur=list[list.length-1].slice();
    }
    var lastI=stops.length-1, lb=box(stops[lastI].plat||stops[lastI].head), endY=lb.y+lb.h*.5;
    stops.forEach(function(s,i){
      var x=lanes[i], top=tops[i], A=wide?room[i]*.6*(i%2?1:-1):0;
      var xr=x;
      /* Between phases there is nothing to steer around, so the boat
         swings out wide, alternating sides (on a phone, out to the right,
         away from the screen edge). */
      sail(xr,top,i&&wide?B*.45*(i%2?-1:1):0);
      anchors.push({p:[xr,top],f:top});
      if(s.dead){
        var d=box(s.dead), dir=(d.x+d.w/2)<x?-1:1, R1=Math.round(B*1.5);
        var ya=d.y+R1+6, yb=ya+2*RT, rw=Math.max(RT*1.7,B*.9);
        /* The rocks sit in the middle of the open water beside the
           heading; the boat comes about well short of them. */
        var gapR=RT*.9+B*.3, off=rw/2+gapR+RT, cx=d.x+d.w/2, xt=cx-dir*off;
        if(dir<0?xt>x-RT*2:xt<x+RT*2){xt=x+dir*RT*2;cx=xt+dir*off;}
        bend([[x,ya],[xt,ya]],R1);
        arc(xt,ya+RT,RT,-Math.PI/2,dir<0?-Math.PI*1.5:Math.PI/2,22).forEach(function(q){c.push(q);});
        cur=[xt,yb];
        bend([[x,yb],[x,yb+R1+12]],R1);
        apex=[xt-dir*RT,ya+RT];
        fork={s:s,f:ya-R1};
        rocks={x:cx,y:ya+RT,w:rw};
        buoy=[rocks.x-dir*rw*.1,rocks.y-rw*.78];   /* moored just beyond the rocks, clear of the turn */
      }
      sail(xr,i===lastI?endY:bots[i],A);
      if(s.plat){
        var pb=box(s.plat);
        setRect(s.slab.top,pb.x+.5,pb.y+.5,pb.w-1,pb.h-1);
        setRect(s.slab.face,pb.x,pb.b,pb.w,D);
        watch(s.plat,pb.y,s.slab);
      }
      if(s.head){watch(s.head,box(s.head).y-vh*LEAD);}
    });
    anchors.push({p:cur.slice(),f:endY});

    /* The departure dock sits just astern of the boat's first berth; the
       arrival dock runs from the last platform out to the channel, and
       appears with it. */
    var py=yS-B*.5-4-wd;
    if(wide) pier(dockA,S[0]-B*2.6,S[0]+B*.34,py,wd,dd);
    else pier(dockA,S[0]-B*.4,S[0]+B*2.8,py,wd,dd);    /* on a phone it runs out to the right, away from the edge */
    var lp=stops[lastI].plat, ez=cur.slice(), qy=ez[1]+B*.5+4, qx=lp?box(lp).x:ez[0]+B*2;
    pier(dockZ,ez[0]-B*.8,Math.max(qx,ez[0]+B*.6),qy,wd,dd);
    if(stops[lastI].slab) stops[lastI].slab.extra=dockEls.all(dockZ);

    /* Finally the whole route is resampled and eased with a wide
       moving average, so no join or turn has a corner left in it. The
       ends are mirrored, so the route still starts and finishes exactly
       at the docks. */
    var pts=smooth(c,Math.max(4,B*.05),B*1.1);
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
       across or back up costs part of its length; the turn at the rocks
       holds the boat a moment. */
    var cost=[0], apexK=apex?nearest(apex):-1, HOLD=vh*.2;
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
        if(k===apexK) keys.push([fk-(HOLD/span)*(f1-f0),cum[k]]);
        keys.push([fk,cum[k]]);
      }
    }
    function focusAt(kk){for(var q=0;q<keys.length;q++){if(keys[q][1]>=cum[kk]) return keys[q][0];}return Infinity;}

    /* Rocks: three low facets breaking the surface. */
    var rb=['','','','',''], rt='';
    if(rocks){
      [[0,0,1],[-.55,.35,.62],[.5,.42,.5]].forEach(function(q){
        var rx=rocks.x+q[0]*rocks.w*.5, ry=rocks.y+q[1]*rocks.w*.35, s=rocks.w*.42*q[2], h=s*.55;
        var pl=[[rx-s,ry+s*.1],[rx-s*.55,ry-s*.55],[rx+s*.3,ry-s*.6],[rx+s,ry-s*.05],[rx+s*.65,ry+s*.5],[rx-s*.4,ry+s*.55]];
        faces(pl,h,0,rb);
        rt+=poly(lifted(pl,h));
      });
      watch(fork.s.dead,focusAt(apexK));
    }
    rockF.forEach(function(p,i){p.setAttribute('d',rb[i]);});
    rockTop.setAttribute('d',rt);

    root.classList.toggle('is-live',!still);
    items.forEach(function(it){
      it.on=still||it.el.classList.contains('is-in');
      if(it.slab) slabOn(it.slab,it.on);
    });
    var first=!geo;
    geo={B:B,still:still,wide:wide,pts:pts,cum:cum,total:cum[cum.length-1],keys:keys,items:items,
      rocks:rocks,buoy:buoy,rockOn:fork?fork.f-vh*.1:Infinity};
    gWake.style.display=still?'none':'';
    hist.length=0;
    target();
    if(first||still) pos=tgt;
    pos=Math.min(pos,geo.total);
    if(still){slip=0;drawBoat(pos,performance.now());}
    else if(first){ang=heading(pos);}
    drawBuoy(performance.now());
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
    var a=at(L-14), b=at(L+14), dx=b[0]-a[0], dy=b[1]-a[1];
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

  /* ---------- the boat ----------
     A low-poly motor launch, modelled in three dimensions and drawn the
     way the slabs are: seen from above and slightly south, so raising a
     point lifts it up the screen. The hull narrows from the waterline to
     the deck, so its faceted sides show all round; a cabin with a raked
     windscreen sits forward of an open well. Each facet is lit flat from
     the upper left. Lengths are in boat lengths: x toward the bow, y to
     starboard, z up. */
  /* A rounded bow and soft stern quarters: still a handful of facets,
     but no sharp points. */
  var WL=(function(){
    var h=[[.5,0],[.45,.1],[.34,.18],[.16,.225],[-.3,.235],[-.44,.21],[-.5,.13]];
    return h.concat(h.slice(1).reverse().map(function(q){return [q[0],-q[1]];}));
  })();
  var DK=WL.map(function(q){return [q[0]*.88-.015,q[1]*.8];});
  var WELL=[[-.17,.12],[-.38,.12],[-.42,.08],[-.42,-.08],[-.38,-.12],[-.17,-.12]];
  var CB=[[.2,.1],[-.12,.13],[-.12,-.13],[.2,-.1]];
  var CR=[[.08,.085],[-.1,.105],[-.1,-.105],[.08,-.085]];
  var ZD=.11, ZC=.21;
  var COL={hull:[92,118,128],deck:[233,230,222],well:[200,196,188],cabin:[238,236,229],roof:[249,248,244],glass:[52,66,74]};
  var LIGHT=(function(){var v=[-.5,-.62,1],m=Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);return v.map(function(c){return c/m;});})();
  var pose={x:0,y:0,a:0};
  function drawBoat(L,now){
    var g=geo, B=g.B, p=at(L), t=now/1000, still=g.still;
    var a=still?heading(L):ang+Math.sin(t*1.15)*.02*life;
    var nx=-Math.sin(a), ny=Math.cos(a);
    var off=still?0:slip+Math.sin(t*.8)*B*.02*life;
    var ox=p[0]+nx*off, oy=p[1]+ny*off, co=Math.cos(a), si=Math.sin(a);
    pose.x=ox;pose.y=oy;pose.a=a;
    var bob=still?0:Math.sin(t*1.9)*life, roll=still?0:Math.sin(t*1.35+.4)*.05*life;
    function P(q,z){
      var x=q[0]*B, y=q[1]*B, zz=(z+.012*bob)*B+y*roll;
      return [ox+x*co-y*si,oy+x*si+y*co,zz];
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
    var W3=WL.map(function(q){return P(q,0);}), D3=DK.map(function(q){return P(q,ZD);});
    var C0=CB.map(function(q){return P(q,ZD);}), C1=CR.map(function(q){return P(q,ZC);});
    var k, cz=ZD*B*.5;
    for(k=0;k<W3.length;k++){
      var j=(k+1)%W3.length;
      face([W3[k],W3[j],D3[j],D3[k]],COL.hull,ox,oy,cz);
    }
    face(D3,COL.deck,ox,oy,-1e3);
    face(WELL.map(function(q){return P(q,ZD+.002);}),COL.well,ox,oy,-1e3);
    for(k=0;k<4;k++){
      var j2=(k+1)%4;
      face([C0[k],C0[j2],C1[j2],C1[k]],k===3?COL.glass:COL.cabin,ox,oy,ZD*B);
    }
    face(C1,COL.roof,ox,oy,-1e3);
    facets.forEach(function(e,i){
      var q=list[i];
      if(!q){e.setAttribute('d','');return;}
      e.setAttribute('d',q.d);e.setAttribute('fill',q.fill);e.setAttribute('stroke',q.fill);e.setAttribute('stroke-width',f(B*.035));
    });
    shadow.setAttribute('d',poly(W3.map(function(q){return [q[0]+B*.05,q[1]+B*.08];})));
    wash.setAttribute('d',poly(WL.map(function(q){return scr(P([q[0]*1.14+.02,q[1]*1.35],0));})));
    wash.setAttribute('opacity',f(.72+.15*bob));
  }

  /* ---------- the wake ----------
     Every few pixels the stern leaves a mark that remembers where it
     was and which way the boat faced. Marks spread sideways and fade as
     they age, so a fast crossing draws a long narrow V and a stopped
     boat's wake settles away to nothing. */
  var hist=[];
  function drawWake(now){
    var B=geo.B;
    var sp=[pose.x-Math.cos(pose.a)*B*.5,pose.y-Math.sin(pose.a)*B*.5];
    var lastH=hist[hist.length-1];
    if(moving&&(!lastH||Math.abs(lastH.x-sp[0])+Math.abs(lastH.y-sp[1])>3)){
      hist.push({x:sp[0],y:sp[1],nx:-Math.sin(pose.a),ny:Math.cos(pose.a),t:now});
    }
    while(hist.length&&now-hist[0].t>WAKE*1000) hist.shift();
    var fb=['','','',''], ab=['','','',''];
    var pts=hist.concat([{x:sp[0],y:sp[1],nx:-Math.sin(pose.a),ny:Math.cos(pose.a),t:now}]);
    for(var i=pts.length-1;i>0;i--){
      var q=pts[i], o=pts[i-1];
      var ag=(now-o.t)/1000/WAKE, bi=Math.min(BANDS-1,Math.floor(ag*BANDS));
      var aq=(now-q.t)/1000;
      var ao=(now-o.t)/1000;
      var s1=B*.16+aq*B*.42, s2=B*.16+ao*B*.42;
      /* The churn right behind the stern settles in about a second. */
      if(ao<1.4) fb[Math.min(BANDS-1,Math.floor(ao/.35))]+='M'+f(q.x)+' '+f(q.y)+'L'+f(o.x)+' '+f(o.y);
      ab[bi]+='M'+f(q.x+q.nx*s1)+' '+f(q.y+q.ny*s1)+'L'+f(o.x+o.nx*s2)+' '+f(o.y+o.ny*s2)+
              'M'+f(q.x-q.nx*s1)+' '+f(q.y-q.ny*s1)+'L'+f(o.x-o.nx*s2)+' '+f(o.y-o.ny*s2);
    }
    for(i=0;i<BANDS;i++){
      foam[i].setAttribute('d',fb[i]);
      foam[i].setAttribute('stroke-width',f(B*(.1-i*.02)));
      foam[i].setAttribute('opacity',[.6,.32,.14,.04][i]);
      arms[i].setAttribute('d',ab[i]);
    }
  }

  function drawBuoy(now){
    var g=geo, bp=g.buoy;
    if(!bp){buoyF.concat([buoyTop,buoyMast,buoyMark]).forEach(function(e){e.setAttribute('d','');});return;}
    var bob=0, lean=0;
    var r=g.B*.13, h=r*.75*(1+.12*bob), x=bp[0], y=bp[1];
    var pl=[];
    for(var k=0;k<8;k++){var a=(k+.5)/8*Math.PI*2;pl.push([x+Math.cos(a)*r,y+Math.sin(a)*r*.85]);}
    var bk=['','','','',''];
    faces(pl,h,0,bk);
    buoyF.forEach(function(e,i){e.setAttribute('d',bk[i]);});
    buoyTop.setAttribute('d',poly(lifted(pl,h)));
    var mx=x+lean*r*.35, my=y-h-r*2.1, w=Math.max(1,r*.12);
    buoyMast.setAttribute('d',poly([[x-w,y-h],[x+w,y-h],[mx+w,my],[mx-w,my]]));
    buoyMark.setAttribute('d',poly([[mx,my-r*.95],[mx+r*.6,my+r*.12],[mx-r*.6,my+r*.12]]));
  }

  /* ---------- the loop ----------
     Runs only while the boat is under way or its wake is settling. */
  var back=false, flip=0, life=0, tgt=0, pos=0, vel=0, ang=null, yaw=0, slip=0, moving=false;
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
    /* The boat has momentum: it gathers way, carries it and slows into
       its stop, rather than sliding along with the scroll. */
    var steps=Math.max(1,Math.ceil(dt/.012)), h=dt/steps;
    for(var q=0;q<steps;q++){vel+=(SPRING*SPRING*(tgt-pos)-2*SPRING*vel)*h;pos+=vel*h;}
    if(pos<0){pos=0;vel=0;}
    if(pos>g.total){pos=g.total;vel=0;}
    if(Math.abs(tgt-pos)<.05&&Math.abs(vel)<.5){pos=tgt;vel=0;}
    moving=Math.abs(vel)>2;
    life+=(Math.min(1,Math.abs(vel)/160)-life)*(1-Math.exp(-dt/.6));
    if(life<.01&&!moving) life=0;
    /* The bow looks a little ahead along the course, leans into bends
       with speed and the hull slips toward the outside of the turn. */
    var a1=heading(pos-24), a2=heading(pos+24);
    var curv=Math.atan2(Math.sin(a2-a1),Math.cos(a2-a1))/48;
    var yawT=Math.max(-.22,Math.min(.22,curv*vel*.06));
    var slipT=Math.max(-g.B*.3,Math.min(g.B*.3,-curv*vel*Math.abs(vel)*.006));
    yaw+=(yawT-yaw)*(1-Math.exp(-dt/.22));
    slip+=(slipT-slip)*(1-Math.exp(-dt/.45));
    /* Scrolling back sails the boat back: it comes about and faces the
       way it's going, and keeps facing that way once it stops. */
    if(vel<-25) back=true; else if(vel>25) back=false;
    flip+=((back?Math.PI:0)-flip)*(1-Math.exp(-dt/.32));
    ang=heading(pos+(back?-1:1)*g.B*.25)+flip+yaw;

    drawBoat(pos,now);
    drawWake(now);

    /* Nothing moves unless the reader does: once the boat has stopped
       and its wake has settled, the loop ends. */
    var turning=Math.abs(flip-(back?Math.PI:0))>.005;
    if(!turning) flip=back?Math.PI:0;
    if(moving||turning||hist.length||life>.01) requestAnimationFrame(frame);
    else running=false;
  }

  /* ---------- reveal ---------- */
  function slabOn(sl,on){
    [sl.top,sl.face].concat(sl.extra||[]).forEach(function(e){e.classList.toggle('j-off',!on);});
  }
  function show(it){
    if(it.on) return;
    it.on=true;
    it.el.classList.add('is-in');
    if(it.slab){
      slabOn(it.slab,true);
    }
  }

  function target(){
    var g=geo, vh=window.innerHeight, de=document.documentElement;
    var focus=vh*FOCUS-root.getBoundingClientRect().top;
    if(g.still||window.pageYOffset+vh>=de.scrollHeight-2) focus=Infinity;
    tgt=g.still?g.total:Math.max(0,Math.min(g.total,along(g.keys,focus)));
    /* A jump (a link to a phase, or a long drag) moves the boat there
       rather than sailing the whole way. */
    if(Math.abs(tgt-pos)>vh*1.6){pos=tgt;vel=0;yaw=0;slip=0;back=false;flip=0;hist.length=0;}
    gRock.classList.toggle('j-off',!(focus>=g.rockOn));
    g.items.forEach(function(it){if(it.y<=focus) show(it);});
  }
  function update(){if(!geo) return;target();kick();}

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
   PASTE ILLUSTRATION
   A pricing block copied by the generic handler: the copy looks the
   same, but its total no longer follows its quantity. An illustration
   of the flaw, not product footage.
   ========================================================= */
(function(){
  'use strict';
  /* The paste illustration: the same text pasted by the first version
     (plain words) and the rebuilt one (spot styling and structure kept,
     the rest in the new proposal's default style). */
  [].forEach.call(document.querySelectorAll('[data-paste]'),function(box){
    var out=box.querySelector('[data-out]'), msg=box.querySelector('.sync-out'), tabs=box.querySelector('.paste-tabs');
    if(!out||!msg||!tabs) return;
    var rebuilt=out.innerHTML, rebuiltMsg=msg.textContent;
    var plain='<p class="pd-plain">'+[].map.call(out.querySelectorAll('p'),function(q){return q.textContent;}).join(' ').replace(/\s+/g,' ').trim()+'</p>';
    var plainMsg='Plain text: the heading, the bold and the structure are gone.';
    var btns=[].slice.call(tabs.querySelectorAll('button'));
    function set(v){
      out.innerHTML=v==='first'?plain:rebuilt;
      msg.textContent=v==='first'?plainMsg:rebuiltMsg;
      out.parentNode.classList.toggle('is-lost',v==='first');
      btns.forEach(function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-v')===v));});
    }
    btns.forEach(function(b){b.addEventListener('click',function(){set(b.getAttribute('data-v'));});});
    tabs.hidden=false;
    set('first');
  });
})();
