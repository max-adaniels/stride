-- Pin the trigger function's search_path (advisor: function_search_path_mutable).
alter function public.set_updated_at() set search_path = '';
