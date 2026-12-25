-- Run with: supabase test db
-- Everything happens in one transaction that is rolled back.
begin;
create extension if not exists pgtap;
select no_plan();

select ok(private.is_blocked_username(u), 'blocks ' || u) from unnest(array[
  -- Reserved names and names that look like someone in charge
  'admin', 'Adm1n', 'a_d_m_i_n', 'admin42', 'Admin_Mac', 'MacKrillionHQ', 'M4cKrillion', 'mcmaster', 'MSU',
  'Official_Mac', 'the_moderator', 'mods',
  -- Plain, inside longer names, and with separators or capitals
  'fuck', 'superfucker', 'xX_shit_Xx', 'ShitHead', 'shithead99', 'BullShit', 'Big_Dick', 'BigDick', 'xXdick_69',
  'big69dick', 'dick99', 'dicks', 'DiCk', 'f_u_c_k', 'x_d_i_c_k_x', 'big_sh_it', 'f9u9c9k',
  -- Look-alike digits
  'sh1t', '5h1t', 'b1tch', 'a55', 'a55h0le', 'n1gg3r', 'ni99a', 'ni66er', 's1ut', 'wh0re', 'd1ck99', '69d1ck',
  'c0ck', 's3x', 'fagg0t', 'h1tl3r', 'r3tard', 'n4z1', 'Sh17',
  -- Stretched letters
  'fuuuuck', 'fuuck', 'shiiiit', 'biiitch', 'diiiick', 'niggger', 'assss',
  -- The worst words, disguised or hidden inside a longer name
  'Boss_nigger', 'bossnigger', 'Boss_N1gG3r', 'blacknigger', 'therenigger', 'Mac_nigger', 'the_rapist', 'TheRapist',
  'n1gG3r', 'iamn1gG3r', 'xn1gG3rx', 'joe_n1gG3r_1', 'nlgger', 'nygger', 'niqqer', 'n16634', 'n1ga', 'N1G3R', 'n1gg',
  'snigger', 'n0i0g0g0e0r', 'the_ni_gg_er', 'r3gg1n', 'iamfuc_k', 'myf4gg0t', 'theCUnt', 'H1T1er',
  -- Other words behind a prefix, capitals or 69
  'iamdick', 'bigass', 'iamsh1t', 'iamb1tCh', 'iamb17Ch', 'thewhorEs', 'whor369',
  -- Symbols, in case a name ever arrives without the format check
  'n!gg3r', 'n.i.g.g.e.r', '$h!t', 'f@gg0t', 'f*u*c*k', 'a$$'
]) u;

select ok(not private.is_blocked_username(u), 'allows ' || u) from unnest(array[
  -- Ordinary words
  'Badminton', 'therapist', 'classic', 'Assassin', 'Dickens', 'Hancock', 'Peacock', 'cocktail', 'grape_soda',
  'rapper', 'saltwater', 'Swanky', 'document', 'cucumber', 'analysis', 'Essex', 'scrape', 'moody', 'annals',
  'pussycat', 'Shiitake', 'MobyDick', 'Maine_Coon', 'SpermWhale', 'retardant', 'MSU_Fan',
  'McMaster_Fan', 'mac_support',
  -- Words that only look bad when joined
  'Push_It', 'PushIt', 'Wish_It', 'Smash_It', 'Pen_Island', 'OpenIsland',
  'RabbitChaser', 'Orbit_Chaser', 'Mac_Until', 'OnlyGGames', 'JamesLuther',
  -- Names
  'Nigel', 'Nigeria', 'Nigar', 'Shakuntala', 'Kunti', 'Kuntz', 'Rio_Negro',
  'Harshit', 'Akshita', 'Ishita', 'Nishit', 'Shital', 'Shittu', 'Yoshitomo', 'Shi_Tao', 'ShiTing', 'PhucKhanh',
  'Nazir', 'Nazia', 'Dickson', 'Cummings', 'Semen', 'Scunthorpe', 'Cassandra', 'Opera_Anna11', 'Ana1',
  -- Numbers
  'Dani1994', 'Ryan1994', 'Titan1991Bable', 'Toni_99', 'Dani_GG', 'ToniGG', 'Ethan166', 'Dan1el', 'M4ri0',
  'Josh17', 'Fish17', 'Ash_17', 'Mac_2026', 'Team_455', '455', '8008', 'Marauder_1'
]) u;

-- The setup guide's way to add terms.
insert into public.blocked_usernames (term, match) values ('zorble', 'word'), ('zorbleton', 'allowed');
select ok(private.is_blocked_username('Big_Zorble'), 'a new term works at once');
select ok(not private.is_blocked_username('Zorbleton'), 'a new exception works at once');

-- A deleted or loosened row is what the migration puts back, so the core terms must be present.
select is((select count(*)::int from public.blocked_usernames
  where match = 'strict' and term in ('nigger', 'nigga', 'faggot', 'fuck', 'cunt', 'hitler')), 6, 'core terms are strict');

-- The API answers exactly as before.
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1"}', true);
set local role authenticated;
select is(public.create_profile('BigDick', null) #>> '{error,code}', 'INVALID_USERNAME', 'refused through the API');
select is(public.create_profile('BigDick', null) #>> '{error,message}', 'That username is not available. Try another.',
  'same message as before');
select is(public.create_profile('Harshit_17', null) #>> '{data,username}', 'Harshit_17', 'accepted through the API');
select is(public.update_profile('n1gg3r', null) #>> '{error,code}', 'INVALID_USERNAME', 'refused when renaming');
select is(public.update_profile('iamn1gG3r', null) #>> '{error,code}', 'INVALID_USERNAME', 'refused behind a prefix');
select is(public.update_profile('n!gger', null) #>> '{error,message}', 'Use 3 to 16 letters, numbers or underscores.',
  'symbols are refused');
select throws_ok('select private.is_blocked_username(''x'')', '42501', null, 'players cannot call the filter directly');
select throws_ok('select * from public.blocked_usernames', '42501', null, 'players cannot read the list');
reset role;

select * from finish();
rollback;
