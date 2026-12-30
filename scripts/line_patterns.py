"""
The small sentences under each stat, filled in from the parquets.

pattern_lines() returns (kind, subject, name, playing, sentence) for every
player, team, season and pair of teams that has enough data. name is what a
sentence calls the player or team, and is empty for seasons and pairs. playing
is whether they played in the latest season. humanize_lines.py then passes them
through the /humanize skill. check() holds the rules of that skill that a
program can test. The wording and the conditions for each sentence are listed in
STREET_POSTER_DESIGN.md, "Keeping that voice when the site is live".
"""

import collections
import re
from pathlib import Path

import duckdb

AGG_DIR = Path(__file__).resolve().parent.parent / "data" / "aggregated"

REN={'Royal Challengers Bangalore':'Royal Challengers Bengaluru','Delhi Daredevils':'Delhi Capitals','Kings XI Punjab':'Punjab Kings','Rising Pune Supergiants':'Rising Pune Supergiant'}
CITY={'Royal Challengers Bengaluru':'Bengaluru','Delhi Capitals':'Delhi','Punjab Kings':'Punjab','Rising Pune Supergiant':'Pune','Mumbai Indians':'Mumbai','Chennai Super Kings':'Chennai','Kolkata Knight Riders':'Kolkata','Rajasthan Royals':'Rajasthan','Sunrisers Hyderabad':'Hyderabad','Deccan Chargers':'Deccan','Gujarat Titans':'Gujarat','Gujarat Lions':'Gujarat Lions','Lucknow Super Giants':'Lucknow','Pune Warriors':'Pune Warriors','Kochi Tuskers Kerala':'Kochi'}
T=lambda t:CITY.get(REN.get(t,t),t)
W='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()
word=lambda n:W[n] if 0<=n<=20 else str(n); Cap=lambda s:s[0].upper()+s[1:]
O='zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split()
times=lambda n:{1:'once',2:'twice'}.get(n,word(n)+' times')
def andl(L,j='and'): L=[str(x) for x in L]; return L[0] if len(L)==1 else ', '.join(L[:-1])+f' {j} '+L[-1]
PART={'de','du','van','der','den','le','von'}
FIRST={'ur','ul','al'}   # Mujeeb Ur Rahman and Shakib Al Hasan go by their first name
def last(n):
    p=[x for x in n.split() if not re.match(r'^\(\d\)$',x)]
    if len(p)>2 and p[1].lower() in FIRST: return p[0]
    for i in range(1,len(p)):
        if p[i].lower() in PART: s=' '.join(p[i:]); return s[0].upper()+s[1:] if p[i][0].islower() else s
    return p[-1]


def pattern_lines(agg_dir=AGG_DIR):
    c=duckdb.connect()
    for f in ('players','players_meta','matches'): c.execute(f"create view {f} as select * from '{agg_dir}/{f}.parquet'")
    for f in ('batting_scorecard','ball_by_ball'): c.execute(f"create view {f} as select * from '{agg_dir}/{f}.parquet' where counted")
    Q=lambda s:c.execute(s).fetchall()
    NM={r[0]:r[1] or r[0] for r in Q("select cricsheet_name,display_name from players_meta")}
    shared=collections.Counter(last(NM.get(p,p)) for (p,) in Q("select distinct player from players"))
    def short(p):
        f=re.sub(r' \(\d\)$','',NM.get(p,p)); s=last(f); return f if shared[s]>=4 else s
    out=[]; shown={r[0] for r in Q('select distinct player from players')}
    now=Q('select max(season) from matches')[0][0]
    def add(k,who,s):
        if not s: return
        name=short(who) if who in shown else who if k=='Titles' else ''
        out.append((k,str(who),name,not name or now in (act if k=='Titles' else se).get(who,()),s))
    # ticket
    se=collections.defaultdict(lambda:collections.defaultdict(set))
    for p,t,y in Q("select player,team,season from players where matches>0"): se[p][y].add(T(t))
    years={y for S in se.values() for y in S}
    loyal=[p for p,S in se.items() if set(S)==years and len({t for y in S for t in S[y]})==1]   # every season, one team
    def ticket(p):
        S=se[p]; ys=sorted(S); n=len(ys); ts=collections.Counter(t for y in ys for t in S[y]); L=short(p); gap=[y for y in range(ys[0],ys[-1]) if y not in S]
        if n==1: return f'One season, {ys[0]}, with {andl(sorted(ts))}.'
        if len(ts)==1:
            t=next(iter(ts))
            al='both' if n==2 else 'all'
            if not gap: return f'{Cap(word(n))} seasons, {al} with {t}.'+(' Nobody else has played every season for the same team.' if loyal==[p] else '')
            if len(gap)<=2: return f"{Cap(word(n))} seasons, {al} with {t}. {L} didn't play in {andl(gap,'or')}."
            return f'{Cap(word(n))} seasons between {ys[0]} and {ys[-1]}, {al} with {t}.'
        if all(len(S[y])==1 for y in ys) and len(ts)==n: return f'{Cap(word(n))} seasons, and a different team each time.'
        (t,k),(_,k2)=ts.most_common(2)
        if k>k2 and k>=3: return f'{Cap(word(n))} seasons with {word(len(ts))} teams. {Cap(word(k))} of them were at {t}.'
        return f'{Cap(word(n))} seasons with {word(len(ts))} teams.'
    for p in se: add('Seasons ticket',p,ticket(p))
    # scores
    sc=collections.defaultdict(list)
    for p,r in Q("select batter,runs from batting_scorecard where balls>0 or coalesce(dismissal,'') not in ('','not out')"): sc[p].append(r)
    for p,L in sc.items():
        n=len(L); cn=collections.Counter(L); mx=max(L); miss=[x for x in range(mx) if x not in cn]
        if n>=100 and miss:
            m=miss[1:3]; add('Never made',p,f"{short(p)} has never made {miss[0]}. "+(f"There's no {andl(m,'or')} either, after {n} innings." if m else f"Every other score up to {mx} is there, after {n} innings."))
        if n>=20:
            k=max(cn.values()); top=sorted(x for x in cn if cn[x]==k)
            if k>=3 and len(top)<=2: add('Most common score',p,f'The most common is {top[0]}, {times(k)}.' if len(top)==1 else f'The most common are {top[0]} and {top[1]}, {times(k)} each.')
    # wickets by over
    ov=collections.defaultdict(dict)
    for p,o,b,w in Q("select bowler,over,count(*) filter(where coalesce(wides,0)=0 and coalesce(noballs,0)=0),count(*) filter(where is_wicket and wicket_kind not in('run out','retired hurt','retired out','obstructing the field')) from ball_by_ball where innings<=2 group by 1,2"): ov[p][o]=(b,w)
    for p,d in ov.items():
        n=sum(w for b,w in d.values()); L=short(p)
        if n<20: continue
        miss=[o for o,(b,w) in sorted(d.items()) if w==0 and b>=30 and o<=20]
        s=f'All {n} wickets, sorted by the over they came in.'
        if len(miss)==1: s+=f" {L} has bowled {d[miss[0]][0]} balls in the {O[miss[0]]} over without taking one."
        elif len(miss)==2: s+=f" There are none yet in the {O[miss[0]]} or the {O[miss[1]]}."
        add('Wickets by over',p,s)
    # chasing average
    r=Q("select batter,innings,sum(runs),count(*) filter(where coalesce(dismissal,'') not in ('','not out','retired hurt')),count(*) from batting_scorecard where innings<=2 group by 1,2")
    ch=collections.defaultdict(dict)
    for p,i,a,o,n in r: ch[p][i]=(a,o,n)
    for p,d in ch.items():
        if len(d)==2 and all(d[i][2]>=25 and d[i][1]>=10 for i in d):
            a=d[2][0]/d[2][1]; f=d[1][0]/d[1][1]; no=d[2][2]-d[2][1]
            add('Average when chasing',p,(f"{a:.1f} average when chasing, helped by {no} not outs. It's {f:.1f} batting first." if no>=10 else f"{a:.1f} average when chasing, and {f:.1f} batting first."))
    # seasons
    for y,w,t,nr,tw in Q("select season,count(*) filter(where winner is not null and winner<>'' and coalesce(result,'') not in('tie','no result')),count(*) filter(where result='tie'),count(*) filter(where result='no result'),count(*) filter(where winner=toss_winner and coalesce(result,'') not in('tie','no result')) from matches where match_stage<>'league_replayed' group by 1 order by 1"):
        ex=[x for x in[(f'{word(t)} '+('was' if t==1 else 'were')+' tied') if t else '',(f'{word(nr)} '+('was' if nr==1 else 'were')+' washed out') if nr else ''] if x]
        add('Season results',y,f'{w} matches had a winner. {Cap(andl(ex))}.' if ex else f'All {w} matches had a winner.')
        add('Toss',y,f'Toss winners won {tw} of {w} matches')
    # head to head
    h=collections.defaultdict(lambda:[0,0,0]); fin=collections.defaultdict(list); tot=collections.Counter(); ti=collections.defaultdict(list); act=collections.defaultdict(set)
    for a,b,w,res,st,y in Q("select team_1,team_2,winner,coalesce(result,''),coalesce(match_stage,''),season from matches order by season,match_number"):
        A,B=sorted((T(a),T(b))); act[A].add(y); act[B].add(y)
        if res in('tie','no result') or not w: h[A,B][2]+=1
        else: h[A,B][0 if T(w)==A else 1]+=1
        if st.lower()=='final': fin[A,B].append(T(w)); ti[T(w)].append(y)
    for (A,B),(x,y,z) in h.items():
        n=x+y; L,l,hi,lo=(A,B,x,y) if x>=y else (B,A,y,x)
        if n==0: s="They've played each other without either side winning."
        elif x==y: s=f"It's level at {x} wins each." if x>1 else "They've won one each."
        elif lo==0: s=f'{L} won the only match between them.' if n==1 else f'{L} have won {"both" if n==2 else "all "+word(n)} matches between them.'
        elif not(now in act[A] and now in act[B]): s=f'{L} finished ahead by {hi} wins to {lo}.'
        else: s=f'{L} lead by {hi} wins to {lo}.'
        add('Head to head',f'{A} v {B}',s)
        F=fin[A,B]; k=len(F)
        if not F: s="They've never met in a final." if now in act[A] and now in act[B] else "They never met in a final."
        elif k==1: s=f"They've met in one final, and {F[0]} won it."
        else:
            w,q=collections.Counter(F).most_common(1)[0]
            s=f"They've met in {word(k)} finals and {w} won "+('both' if q==k==2 else 'all of them' if q==k else word(q))+'.' if q*2!=k else f"They've met in {word(k)} finals and won {word(q)} each."
        add('Finals between them',f'{A} v {B}',s)
    for t in act:
        y=ti[t]; n=len(act[t]); cur=now in act[t]
        add('Titles',t,(f'Still waiting for a first title after {word(n)} seasons.' if cur else f'Played {word(n)} season{"s" if n>1 else ""} and never won it.') if not y else f'One title, in {y[0]}.' if len(y)==1 else f'{Cap(word(len(y)))} titles, the last in {y[-1]}.')
    return out


BAN='delve leverage utilize robust comprehensive streamline furthermore moreover crucial pivotal vibrant testament showcase boasts notably marigold tooth teeth stunning breathtaking iconic'.split()
def check(s,maxlen=170):
    e=[]; low=s.lower()
    if re.search('[\u2014\u2013;\u2018\u2019\u201c\u201d]',s): e.append('punctuation')
    if any(re.search(rf'\b{b}\b',low) for b in BAN): e.append('banned word')
    if re.search(r'\b(he|she|his|her|him|hers)\b',low): e.append('pronoun')
    if re.search(r'\b(nan|null|undefined|none type|infinity)\b',low) or '  ' in s: e.append('blank value')
    if re.search(r'(?<![\d.,])1 (runs|matches|wickets|innings|balls|wins|seasons|titles|times)\b(?<!innings)',low) or re.search(r'\bone (runs|matches|wickets|wins|seasons|titles|teams)\b',low): e.append('one plural')
    if re.search(r"\bnot (just|only)\b|isn't .{1,40}, it's|, not (a|an|the) ",low): e.append('not X but Y')
    F=[x for x in re.split(r'(?<=[.!?])(?<!\b[A-Z]\.)\s+',s) if x]   # the dots in R. P. Singh don't end a sentence
    sh=[len(x.split())<=4 for x in F]
    if any(a and b for a,b in zip(sh,sh[1:])): e.append('two clipped lines')
    if len(s)>maxlen: e.append('too long')
    return e
