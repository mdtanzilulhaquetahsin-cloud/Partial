'use strict';

// Coefficients are stored in ascending powers: [c0, c1, c2] = c0 + c1*x + c2*x^2.
const EPS = 1e-8;
const nearZero = n => Math.abs(n) < EPS;
const trim = p => {
  const a = [...p];
  while (a.length > 1 && nearZero(a[a.length - 1])) a.pop();
  return a.length ? a : [0];
};
const degree = p => trim(p).length - 1;
const addPoly = (a,b) => trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]||0)+(b[i]||0)));
const scalePoly = (a,k) => trim(a.map(v=>v*k));
const subPoly = (a,b) => addPoly(a,scalePoly(b,-1));
function mulPoly(a,b) {
  const out=Array(a.length+b.length-1).fill(0);
  a.forEach((v,i)=>b.forEach((w,j)=>out[i+j]+=v*w));
  return trim(out);
}
function powPoly(a,n) {
  if (!Number.isInteger(n) || n<0 || n>20) throw Error('Polynomial powers must be integers from 0 to 20.');
  let out=[1], base=a, k=n;
  while(k){if(k%2)out=mulPoly(out,base);k=Math.floor(k/2);if(k)base=mulPoly(base,base);}
  return out;
}
function divPoly(a,b) {
  a=trim(a);b=trim(b);
  if(b.length===1 && nearZero(b[0])) throw Error('Division by the zero polynomial.');
  let r=[...a], q=Array(Math.max(1,degree(a)-degree(b)+1)).fill(0);
  while(!(r.length===1&&nearZero(r[0])) && degree(r)>=degree(b)) {
    const shift=degree(r)-degree(b), c=r[r.length-1]/b[b.length-1];
    q[shift]=c;
    for(let i=0;i<b.length;i++) r[i+shift]-=c*b[i];
    r=trim(r);
  }
  return {quotient:trim(q),remainder:trim(r)};
}

function tokenize(source) {
  const tokens=[]; let i=0;
  while(i<source.length) {
    const c=source[i];
    if(/\s/.test(c)){i++;continue;}
    if(/[0-9.]/.test(c)) {
      const start=i; let dots=0;
      while(i<source.length && /[0-9.]/.test(source[i])) {if(source[i]==='.')dots++;i++;}
      const raw=source.slice(start,i);
      if(dots>1 || raw==='.') throw Error(`Invalid number: ${raw}`);
      tokens.push({type:'NUMBER',value:Number(raw)}); continue;
    }
    if(c==='x' || c==='X'){tokens.push({type:'X'});i++;continue;}
    if('+-*/^()'.includes(c)){tokens.push({type:c});i++;continue;}
    throw Error(`Unsupported character “${c}”. Use x, numbers, operators and parentheses.`);
  }
  tokens.push({type:'EOF'}); return tokens;
}

// Pratt parser. Binding powers encode precedence; exponentiation is right-associative.
function parse(source) {
  const t=tokenize(source); let pos=0;
  const peek=()=>t[pos];
  const take=()=>t[pos++];
  const beginsAtom=x=>['NUMBER','X','('].includes(x.type);
  function expr(minBP=0) {
    const token=take(); let left;
    if(token.type==='NUMBER') left={type:'number',value:token.value};
    else if(token.type==='X') left={type:'variable'};
    else if(token.type==='-') left={type:'unary',op:'-',arg:expr(25)};
    else if(token.type==='+') left=expr(25);
    else if(token.type==='(') {
      left=expr();
      if(take().type!==')') throw Error('Missing closing parenthesis.');
    } else throw Error('Expected a number, x, or parenthesized expression.');

    while(true) {
      const next=peek(); let op=next.type, implicit=false;
      if(beginsAtom(next)){op='*';implicit=true;}
      const bp={'+':[10,11],'-':[10,11],'*':[20,21],'/':[20,21],'^':[30,30]}[op];
      if(!bp || bp[0]<minBP) break;
      if(!implicit) take();
      const right=expr(bp[1]);
      left={type:'binary',op,left,right};
    }
    return left;
  }
  const ast=expr();
  if(peek().type!=='EOF') throw Error('Unexpected extra input. Check adjacent numbers and operators.');
  return ast;
}

// Convert any supported expression into numerator/denominator polynomials.
function toRational(node) {
  if(node.type==='number') return {n:[node.value],d:[1]};
  if(node.type==='variable') return {n:[0,1],d:[1]};
  if(node.type==='unary') {const a=toRational(node.arg);return {n:scalePoly(a.n,-1),d:a.d};}
  const a=toRational(node.left), b=toRational(node.right);
  switch(node.op) {
    case '+': return {n:addPoly(mulPoly(a.n,b.d),mulPoly(b.n,a.d)),d:mulPoly(a.d,b.d)};
    case '-': return {n:subPoly(mulPoly(a.n,b.d),mulPoly(b.n,a.d)),d:mulPoly(a.d,b.d)};
    case '*': return {n:mulPoly(a.n,b.n),d:mulPoly(a.d,b.d)};
    case '/':
      if(b.n.length===1&&nearZero(b.n[0])) throw Error('Division by an expression equal to zero.');
      return {n:mulPoly(a.n,b.d),d:mulPoly(a.d,b.n)};
    case '^': {
      if(b.d.length!==1 || b.n.length!==1 || !Number.isInteger(b.n[0])) throw Error('For V1, exponents must be integer constants.');
      const k=b.n[0]; if(Math.abs(k)>12) throw Error('For V1, exponent magnitude cannot exceed 12.');
      if(k>=0) return {n:powPoly(a.n,k),d:powPoly(a.d,k)};
      if(a.n.length===1&&nearZero(a.n[0])) throw Error('Zero cannot have a negative exponent.');
      return {n:powPoly(a.d,-k),d:powPoly(a.n,-k)};
    }
  }
  throw Error('Unsupported expression operation.');
}

function integerize(poly) {
  // Rational-root theorem is applied after scaling decimal coefficients to integers.
  const p=trim(poly); let scale=1;
  for(let digits=0;digits<=6;digits++) {
    const s=10**digits;
    if(p.every(v=>Math.abs(v*s-Math.round(v*s))<1e-6)){scale=s;break;}
  }
  const ints=p.map(v=>Math.round(v*scale));
  let gcd=ints.reduce((g,v)=>gcdInt(g,Math.abs(v)),0)||1;
  return ints.map(v=>v/gcd);
}
function gcdInt(a,b){while(b){[a,b]=[b,a%b];}return a;}
function divisors(n) {
  n=Math.abs(n); if(n===0)return [0]; const out=[];
  for(let i=1;i<=Math.floor(Math.sqrt(n));i++) if(n%i===0){out.push(i);if(i!==n/i)out.push(n/i);}
  return out;
}
function rationalRootCandidates(poly) {
  const p=integerize(poly); const c=p[0], lead=p[p.length-1];
  if(c===0) return [0];
  const nums=divisors(c), dens=divisors(lead), seen=new Set(), roots=[];
  for(const a of nums) for(const b of dens) for(const sign of [-1,1]) {
    const r=sign*a/b, key=String(Number(r.toFixed(10)));
    if(!seen.has(key)){seen.add(key);roots.push(r);}
  }
  return roots.sort((a,b)=>a-b);
}
function evaluatePoly(p,x){return p.reduceRight((acc,c)=>acc*x+c,0);}
function divideByRoot(p,r) {
  // Synthetic division by (x-r).
  const n=p.length-1, q=Array(n).fill(0); q[n-1]=p[n];
  for(let i=n-2;i>=0;i--) q[i]=p[i+1]+r*q[i+1];
  const rem=p[0]+r*q[0];
  if(!nearZero(rem)) throw Error('Internal factorization check failed.');
  return trim(q);
}
function factorLinear(poly) {
  let p=trim(poly); const factors=[];
  if(p.length===1) return {constant:p[0],factors};
  while(degree(p)>0) {
    let found=null;
    for(const r of rationalRootCandidates(p)) if(Math.abs(evaluatePoly(p,r))<1e-6){found=r;break;}
    if(found===null) throw Error(`V1 cannot factor the remaining denominator factor: ${formatPoly(p)}. It may contain an irreducible quadratic or irrational roots.`);
    let multiplicity=0;
    while(degree(p)>0 && Math.abs(evaluatePoly(p,found))<1e-6){p=divideByRoot(p,found);multiplicity++;}
    factors.push({root:found,multiplicity});
  }
  return {constant:p[0],factors};
}
function solveLinear(A,b) {
  const n=b.length, m=A.map((row,i)=>[...row,b[i]]);
  for(let col=0;col<n;col++) {
    let pivot=col;
    for(let row=col+1;row<n;row++) if(Math.abs(m[row][col])>Math.abs(m[pivot][col]))pivot=row;
    if(nearZero(m[pivot][col])) throw Error('Could not solve the coefficient system (singular matrix).');
    [m[col],m[pivot]]=[m[pivot],m[col]];
    const d=m[col][col]; for(let j=col;j<=n;j++)m[col][j]/=d;
    for(let row=0;row<n;row++) if(row!==col){const k=m[row][col];for(let j=col;j<=n;j++)m[row][j]-=k*m[col][j];}
  }
  return m.map(row=>row[n]);
}
function decompose(numerator,denominator) {
  numerator=trim(numerator); denominator=trim(denominator);
  if(denominator.length===1&&nearZero(denominator[0])) throw Error('The denominator is zero.');
  const division=divPoly(numerator,denominator), rem=division.remainder;
  const fact=factorLinear(denominator);
  const terms=[];
  for(const f of fact.factors) for(let k=1;k<=f.multiplicity;k++) {
    let basis=[1];
    for(const g of fact.factors) for(let j=0;j<g.multiplicity-(g.root===f.root?k:0);j++) basis=mulPoly(basis,[-g.root,1]);
    basis=scalePoly(basis,fact.constant);
    terms.push({root:f.root,power:k,basis});
  }
  const n=degree(denominator);
  if(n===0) return {quotient:division.quotient,terms:[],remainder:rem,denominator,factors:fact.factors,verified:true};
  const A=Array.from({length:n},(_,i)=>terms.map(t=>t.basis[i]||0));
  const b=Array.from({length:n},(_,i)=>rem[i]||0);
  const constants=solveLinear(A,b);
  terms.forEach((t,i)=>t.coefficient=constants[i]);
  let rebuilt=[0]; terms.forEach(t=>rebuilt=addPoly(rebuilt,scalePoly(t.basis,t.coefficient)));
  const verified=Array.from({length:n},(_,i)=>Math.abs((rebuilt[i]||0)-(rem[i]||0))<1e-6).every(Boolean);
  if(!verified) throw Error('Verification failed; numerical coefficients did not reconstruct the remainder.');
  return {quotient:division.quotient,terms,remainder:rem,denominator,factors:fact.factors,verified};
}

function formatNumber(x) {
  if(nearZero(x))return '0';
  const rounded=Math.round(x); if(Math.abs(x-rounded)<1e-7)return String(rounded);
  // Prefer simple fractions when a small denominator represents the value accurately.
  for(let d=2;d<=100;d++){const n=Math.round(x*d);if(Math.abs(x-n/d)<1e-8)return d===1?String(n):`${n}/${d}`;}
  return Number(x.toPrecision(7)).toString();
}
function formatPoly(p) {
  p=trim(p); let out='';
  for(let i=p.length-1;i>=0;i--){const c=p[i];if(nearZero(c))continue;const abs=Math.abs(c), coeff=i===0?formatNumber(abs):(Math.abs(abs-1)<EPS?'':formatNumber(abs))+'x'+(i===1?'':`^${i}`);if(!out)out=(c<0?'-':'')+coeff;else out+=(c<0?' - ':' + ')+coeff;}
  return out||'0';
}
function formatFactor(root,power=1) {const inside=root<0?`x + ${formatNumber(-root)}`:`x - ${formatNumber(root)}`;return `(${inside})${power===1?'':`^${power}`}`;}
function formatTerm(t) {
  const c=t.coefficient, sign=c<0?' - ':' + ', a=Math.abs(c), coeff=Math.abs(a-1)<EPS?'':formatNumber(a);
  return {sign,body:`${coeff}/(${formatFactor(t.root,t.power).slice(1,-1)})`};
}
function rationalApprox(x) {
  for(let d=1;d<=100;d++){const n=Math.round(x*d);if(Math.abs(x-n/d)<1e-8)return {n,d};}
  return {n:x,d:1};
}
function formatPartialFraction(coefficient, factor) {
  const r=rationalApprox(Math.abs(coefficient));
  if(r.d===1) return `${formatNumber(r.n)}/${factor}`;
  return `${formatNumber(r.n)}/(${formatNumber(r.d)}·${factor})`;
}
function formatDecomposition(result) {
  const pieces=[];
  if(!nearZero(result.quotient[0])||result.quotient.length>1) pieces.push(formatPoly(result.quotient));
  result.terms.forEach(t=>{
    if(nearZero(t.coefficient))return;
    const body=formatPartialFraction(t.coefficient,formatFactor(t.root,t.power));
    pieces.push((pieces.length?(t.coefficient<0?' - ':' + '):(t.coefficient<0?'-':''))+body);
  });
  return pieces.join('')||'0';
}
function latexNumber(x) {
  const a = rationalApprox(x);
  if (typeof a.n === 'number' && a.d === 1) return formatNumber(a.n);
  if (a.d === 1) return formatNumber(a.n);
  return `\\frac{${formatNumber(a.n)}}{${a.d}}`;
}
function latexPoly(p) {
  p=trim(p); const pieces=[];
  for(let i=p.length-1;i>=0;i--) {
    const c=p[i]; if(nearZero(c)) continue;
    const abs=Math.abs(c); let coeff='';
    if(i===0) coeff=latexNumber(abs);
    else {
      if(Math.abs(abs-1)>EPS) coeff=latexNumber(abs)+'\\,';
      coeff += 'x'+(i===1?'':`^{${i}}`);
    }
    if(!pieces.length) pieces.push((c<0?'-':'')+coeff);
    else pieces.push((c<0?' - ':' + ')+coeff);
  }
  return pieces.join('') || '0';
}
function latexFactor(root,power=1) {
  const inside=root<0?`x+${latexNumber(-root)}`:`x-${latexNumber(root)}`;
  return `\\left(${inside}\\right)${power===1?'':`^{${power}}`}`;
}
function latexCoefficientFraction(coefficient, factor) {
  const a=rationalApprox(Math.abs(coefficient));
  const numerator=formatNumber(a.n);
  const denominator=(a.d===1?'':`${a.d}\\,`)+factor;
  return `\\frac{${numerator}}{${denominator}}`;
}
function latexDecomposition(r) {
  const pieces=[];
  const q=latexPoly(r.quotient);
  if(!(r.quotient.length===1&&nearZero(r.quotient[0]))) pieces.push(q);
  r.terms.forEach(t=>{
    if(nearZero(t.coefficient)) return;
    const body=latexCoefficientFraction(t.coefficient,latexFactor(t.root,t.power));
    if(!pieces.length) pieces.push((t.coefficient<0?'-':'')+body);
    else pieces.push((t.coefficient<0?' - ':' + ')+body);
  });
  return pieces.join('')||'0';
}
function coefficientSymbol(index) {
  // Use conventional partial-fraction constants A, B, C, ... rather than A_1, A_2, ...
  if (index < 26) return String.fromCharCode(65 + index);
  return `A_{${index - 25}}`;
}
function renderResult(expr,r) {
  const out=document.getElementById('output');
  const quotientNonzero=!(r.quotient.length===1&&nearZero(r.quotient[0]));
  const factorText=r.factors.map(f=>latexFactor(f.root,f.multiplicity)).join('\\cdot ');
  const Aterms=r.terms.map((t,i)=>`${coefficientSymbol(i)}\\,${latexPoly(t.basis)}`).join(' + ');
  const coefficientLines=r.terms.map((t,i)=>`${coefficientSymbol(i)}=${latexNumber(t.coefficient)}`);
  const steps=[];
  steps.push(`<section class="step"><h3>1. Read the expression</h3><div class="math-display">\\[${escapeHTML(expr).replace(/\^([0-9]+)/g,'^{$1}')}\\]</div><p class="muted">The parser converts your input into numerator and denominator polynomials.</p></section>`);
  steps.push(`<section class="step"><h3>2. Polynomial division</h3><div class="math-display">\\[${latexPoly(r.numerator)}=${latexPoly(r.denominator)}\\left(${latexPoly(r.quotient)}\\right)+\\left(${latexPoly(r.remainder)}\\right)\\]</div><p class="muted">${quotientNonzero?'The fraction is improper, so we separate its polynomial quotient.':'The numerator degree is smaller than the denominator degree, so the quotient is zero.'}</p></section>`);
  steps.push(`<section class="step"><h3>3. Factor the denominator</h3><div class="math-display">\\[${factorText||latexPoly(r.denominator)}\\]</div><p class="muted">Every factor is linear in this version. Repeated factors are shown with their multiplicities.</p></section>`);
  steps.push(`<section class="step"><h3>4. Set up the partial fractions</h3><div class="math-display">\\[${r.terms.length?r.terms.map((t,i)=>`\\frac{${coefficientSymbol(i)}}{${latexFactor(t.root,t.power)}}`).join(' + '):'0'}\\]</div><p class="muted">A factor with multiplicity m contributes terms with powers 1, 2, ..., m.</p></section>`);
  steps.push(`<section class="step"><h3>5. Clear denominators</h3><div class="math-display">\\[${latexPoly(r.remainder)}=${Aterms||'0'}\\]</div><p class="muted">Expanding and collecting equal powers of x gives a system of linear equations.</p><div class="math-display">\\[${coefficientLines.join('\\qquad ')}\\]</div></section>`);
  out.innerHTML=`<section class="result-card"><h2>Final decomposition</h2><div class="math-display final-math">\\[${latexDecomposition(r)}\\]</div></section>${steps.join('')}<section class="result-card"><h2>Verification</h2><p class="status">✓ Reconstructed remainder matches the original remainder.</p><div class="math-display">\\[${latexPoly(r.numerator)}=${latexPoly(r.denominator)}\\left(${latexPoly(r.quotient)}\\right)+${latexPoly(r.remainder)}\\]</div></section>`;
  if(window.MathJax && window.MathJax.typesetPromise) {
    window.MathJax.typesetPromise([out]).catch(err=>console.error('MathJax rendering error:',err));
  }
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function solveInput() {
  const error=document.getElementById('error');error.textContent='';
  try {
    const source=document.getElementById('expression').value.trim();
    if(!source)throw Error('Enter a rational expression first.');
    const ast=parse(source), rat=toRational(ast);
    if(rat.d.length===1&&nearZero(rat.d[0]))throw Error('The denominator is zero.');
    const result=decompose(rat.n,rat.d);
    result.numerator=rat.n;result.denominator=rat.d;
    renderResult(source,result);
  } catch(e) {error.textContent=e.message;document.getElementById('output').innerHTML='';}
}
document.getElementById('solve').addEventListener('click',solveInput);
document.getElementById('clear').addEventListener('click',()=>{document.getElementById('expression').value='';document.getElementById('error').textContent='';document.getElementById('output').innerHTML='';document.getElementById('expression').focus();});
document.querySelectorAll('.example').forEach(button=>button.addEventListener('click',()=>{document.getElementById('expression').value=button.dataset.expression;solveInput();}));
document.getElementById('expression').addEventListener('keydown',e=>{if(e.key==='Enter')solveInput();});
solveInput();
