// SPDX-License-Identifier: AGPL-3.0-only
// Local BM25 retrieval. Only source texts explicitly selected in the reader enter this function.
export type Source={
  id:string
  label:string
  text:string
  target:{day:string}|{doc:string}
}
export type Hit={source:Source,quote:string}
const stopWords=new Set(('an am als auf aus bei bis bin das dein dem den der die diese dieser des dich du ein eine einen einer es für '+
  'habe hat haben hatte hatten heute ich im in ist mein meine meinen meiner mir mit nach oder sich sind so über um und vom von '+
  'vor wann war waren was welche welchen welcher wem wer wie wo wurde zu zum zur').split(' '))
function tokens(text:string,spellings?:Map<string,string>) {
  const words=text.match(/[\p{Letter}\p{Number}\p{Mark}]+/gu)??[]
  return words.map(word=>{
    const key=word.normalize('NFC').toLowerCase().replace(/ß/g,'ss')
    if(spellings&&!spellings.has(key))spellings.set(key,word)
    return key
  }).filter(w=>!stopWords.has(w))
}
function passages(source:Source) {
  // Preserve the original throughout. A line stays intact, including punctuation and negations.
  return source.text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
}
export function localSearch(sources:Source[],question:string):Hit[] {
  if(sources.length>25)throw new Error('Höchstens 25 Quellen auswählen.')
  const terms=[...new Set(tokens(question.slice(0,240)))]
  if(!terms.length)return []
  const frequencies=new Map<string,number>()
  const wanted=new Set(terms)
  let length=0, count=0
  const lines=sources.flatMap(source=>passages(source).map(quote=>{
    const words=tokens(quote)
    length+=words.length
    count++
    const freq=new Map<string,number>()
    for(const word of words)if(wanted.has(word))freq.set(word,(freq.get(word)??0)+1)
    for(const word of freq.keys()) frequencies.set(word,(frequencies.get(word)??0)+1)
    return {source,quote,freq,size:words.length}
  }).filter(line=>line.freq.size))
  if(!lines.length)return []
  const mean=length/count, k=1.2, b=0.75
  function score({freq,size}:typeof lines[number]){
    let sum=0
    for(const [term,n] of freq){
      const df=frequencies.get(term)!
      const idf=Math.log(1+(count-df+0.5)/(df+0.5))
      sum+=idf*(n*(k+1))/(n+k*(1-b+b*size/mean))
    }
    return sum
  }
  return lines.map(line=>({line,score:score(line)})).sort((a,b)=>b.score-a.score)
    .slice(0,8).map(({line:{source,quote}})=>({source,quote}))
}

export type Topic={term:string,sources:Source[]}
// Fit TF-IDF on the current selection. Complete linkage prevents unrelated
// notes from being joined through just one intermediate document.
export function topicGroups(sources:Source[]):Topic[] {
  if(sources.length>25)throw new Error('Höchstens 25 Quellen auswählen.')
  const spellings=new Map<string,string>()
  const frequency=new Map<string,number>()
  const vectors=sources.map(s=>{
    const counts=new Map<string,number>()
    for(const word of tokens(s.text,spellings))if(word.length>=3&&/\p{Letter}/u.test(word))
      counts.set(word,(counts.get(word)??0)+1)
    for(const word of counts.keys())frequency.set(word,1+(frequency.get(word)??0))
    return counts
  })
  for(const vector of vectors){
    let squares=0
    for(const [term,count] of vector){
      const idf=1+Math.log((1+sources.length)/(1+frequency.get(term)!))
      const weight=idf*(1+Math.log(count))
      vector.set(term,weight)
      squares+=weight*weight
    }
    for(const [term,weight] of vector)vector.set(term,weight/Math.sqrt(squares))
  }
  const similarities=vectors.map(a=>vectors.map(b=>{
    let score=0
    for(const [word,x] of a)score+=x*(b.get(word)??0)
    return score
  }))
  const groups=sources.map((_,i)=>({indices:[i],common:[...vectors[i].keys()]}))
  while(groups.length>1){
    let best=0.1,pair:[number,number]|undefined
    for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
      const a=groups[i],b=groups[j]
      const score=Math.min(...a.indices.flatMap(x=>b.indices.map(y=>similarities[x][y])))
      if(score>best&&a.common.some(term=>b.indices.every(index=>vectors[index].has(term)))){
        best=score
        pair=[i,j]
      }
    }
    if(!pair)break
    const [i,j]=pair
    const a=groups[i],b=groups.splice(j,1)[0]
    a.indices.push(...b.indices)
    a.common=a.common.filter(term=>b.indices.every(index=>vectors[index].has(term)))
  }
  return groups.sort((a,b)=>b.indices.length-a.indices.length).map(({indices,common})=>{
    let term='',max=0
    for(const word of common){
      const score=indices.reduce((total,i)=>total+vectors[i].get(word)!,0)
      if(score>max){term=spellings.get(word)!;max=score}
    }
    return {term,sources:indices.map(i=>sources[i])}
  })
}
