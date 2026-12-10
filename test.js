const fs = require('fs');
const vm = require('vm');
const elements = {};
function el(id){return elements[id] ||= {value:'',textContent:'',innerHTML:'',dataset:{},addEventListener(){},focus(){}};}
const document = {getElementById:el,querySelectorAll(){return []}};
const context = {document,console,Math,Number,String,Array,Error};
vm.createContext(context);
const source=fs.readFileSync(__dirname+'/app.js','utf8')+`\n;
const cases = [
 ['(x^2+3x+2)/(x^2-1)', '1 + 3/(x - 1)'],
 ['(2x+3)/((x-1)(x+2))', '1/(3·(x + 2)) + 5/(3·(x - 1))'],
 ['(x^2+1)/((x-1)^2(x+2))', '5/(9·(x + 2)) + 4/(9·(x - 1)) + 2/(3·(x - 1)^2)'],
 ['(x^3+1)/(x^2-1)', 'x + 1/(x - 1)'],
 ['(x+1)/(2(x-1))', '1/2 + 1/(x - 1)'],
 ['x/(2x+2)', '1/2 - 1/(2·(x + 1))'],
 ['(x-2)/(x^2-4)', '1/(x + 2)']
];
for (const [input, expected] of cases) {
 const rat=toRational(parse(input)); const r=decompose(rat.n,rat.d); r.numerator=rat.n;r.denominator=rat.d;
 const got=formatDecomposition(r);
 if(got!==expected) throw Error(input+' expected '+expected+' but got '+got);
 if(!r.verified) throw Error('verification failed '+input);
 console.log('PASS',input,'=>',got);
}
const invalid=['(x+1','x//2','x^1.5','x+@'];
for(const input of invalid){let failed=false;try{toRational(parse(input));}catch(e){failed=true;}if(!failed)throw Error('Invalid input accepted: '+input);console.log('PASS rejects',input);}
`;
vm.runInContext(source,context);
