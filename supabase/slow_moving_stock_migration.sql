-- PicklePro Slow-Moving Stock & Small-Shop Redistribution Supabase Migration
-- Run this in your Supabase SQL editor to enable persistent backend storage for redistribution modules.

create table if not exists public.wholesale_shops (
  id text primary key,
  shop_name text not null,
  owner_name text,
  phone text,
  address text,
  city text,
  district text,
  state text,
  pin_code text,
  lat numeric,
  lng numeric,
  category text,
  preferred_packet_sizes jsonb default '[]'::jsonb,
  preferred_products jsonb default '[]'::jsonb,
  expected_order_qty numeric default 0,
  payment_terms text,
  notes text,
  last_contact_date text,
  relationship_status text,
  contact_history jsonb default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.repackaging_jobs (
  id text primary key,
  batch_id text not null,
  product_id text not null,
  product_name text not null,
  bulk_qty_used_kg numeric not null,
  packet_size_grams numeric not null,
  planned_packets integer not null,
  actual_packets integer not null,
  rejected_packets integer not null,
  packaging_wastage_kg numeric not null,
  remaining_bulk_kg numeric not null,
  packaging_material_lot text,
  label_version text,
  batch_code text,
  start_date text,
  completion_date text,
  operator text,
  supervisor text,
  status text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.wholesale_offers (
  id text primary key,
  shop_id text not null,
  shop_name text not null,
  product_id text not null,
  product_name text not null,
  batch_id text not null,
  packet_size text not null,
  packet_count integer not null,
  total_quantity_kg numeric not null,
  wholesale_price_per_packet numeric not null,
  total_offer_value_inr numeric not null,
  min_order_quantity numeric not null,
  validity_date text,
  delivery_estimate text,
  notes text,
  status text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.wholesale_orders (
  id text primary key,
  offer_id text,
  shop_id text not null,
  shop_name text not null,
  product_id text not null,
  product_name text not null,
  batch_id text not null,
  packet_size text not null,
  packet_count integer not null,
  total_quantity_kg numeric not null,
  agreed_price_per_packet numeric not null,
  total_value_inr numeric not null,
  expected_delivery_date text,
  status text not null,
  payment_terms text,
  timeline jsonb default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security (RLS)
alter table public.wholesale_shops enable row level security;
alter table public.repackaging_jobs enable row level security;
alter table public.wholesale_offers enable row level security;
alter table public.wholesale_orders enable row level security;

-- Create permissive public/authenticated policies for demo & production flexibility
create policy "Allow all access to wholesale_shops" on public.wholesale_shops for all using (true) with check (true);
create policy "Allow all access to repackaging_jobs" on public.repackaging_jobs for all using (true) with check (true);
create policy "Allow all access to wholesale_offers" on public.wholesale_offers for all using (true) with check (true);
create policy "Allow all access to wholesale_orders" on public.wholesale_orders for all using (true) with check (true);
