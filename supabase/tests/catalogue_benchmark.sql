-- Synthetic, isolated catalogue. This does not add articles to the actual website.
begin;
set local statement_timeout='20s';
create temporary table sample_docs(id bigint primary key, title text not null, summary text not null,
  sort_time timestamptz not null, slug text not null, search tsvector generated always as
    (to_tsvector('dutch'::regconfig,title||' '||summary)) stored) on commit drop;
create index sample_cards on sample_docs(sort_time desc,id);
create index sample_search on sample_docs using gin(search);
create temporary table sample_results(n int,cards_ms numeric,search_ms numeric,results int) on commit drop;
do $measure$
declare size int; previous int:=0; tick timestamptz; t numeric; hits int;
begin
  foreach size in array array[500,10000] loop
    insert into sample_docs(id,title,summary,sort_time,slug)
      select n, (tr.copy->>'title')||' '||(tr.copy->>'accent')||' '||n, tr.copy->>'summary',now()-n*interval '1 minute','artikel-'||n
      from generate_series(previous+1,size) n join (
        select row_number() over(order by i.stable_key) seq,copy from cms.items i
        join cms.translations tr on tr.revision_id=i.live_id and tr.locale='nl' where i.kind='article'
      ) tr on mod(n,6)+1=tr.seq;
    analyze sample_docs;
    tick:=clock_timestamp();
    for x in 1..50 loop
      perform title,summary,slug from sample_docs where sort_time<now()-interval '10 minutes' order by sort_time desc,id limit 9;
    end loop;
    t:=extract(epoch from clock_timestamp()-tick)*1000/50;
    tick:=clock_timestamp();
    for x in 1..50 loop
      select count(*) into hits from (select title,slug from sample_docs
        where search @@ plainto_tsquery('dutch','gesprek') order by sort_time desc,id limit 9) page;
    end loop;
    insert into sample_results values(size,round(t,3),round(extract(epoch from clock_timestamp()-tick)*1000/50,3),hits);
    previous:=size;
  end loop;
end $measure$;
select * from sample_results;
rollback;
