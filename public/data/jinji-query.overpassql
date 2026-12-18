[out:json][timeout:45];
(
  way[building](31.303,120.664,31.322,120.686);
  rel[type=multipolygon][building](31.303,120.664,31.322,120.686);
  way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|footway|path|cycleway|steps|primary_link|secondary_link|tertiary_link)$"](31.303,120.664,31.322,120.686);
  way[waterway~"^(river|canal|stream|riverbank)$"](31.303,120.664,31.322,120.686);
  way[natural~"^(water|wetland|wood|grassland)$"](31.303,120.664,31.322,120.686);
  rel[type=multipolygon][natural~"^(water|wetland|wood|grassland)$"](31.303,120.664,31.322,120.686);
  way[leisure~"^(park|garden|nature_reserve|recreation_ground)$"](31.303,120.664,31.322,120.686);
  rel[type=multipolygon][leisure~"^(park|garden|nature_reserve|recreation_ground)$"](31.303,120.664,31.322,120.686);
  way[landuse~"^(grass|forest|recreation_ground|village_green|meadow|greenfield)$"](31.303,120.664,31.322,120.686);
  rel[type=multipolygon][landuse~"^(grass|forest|recreation_ground|village_green|meadow|greenfield)$"](31.303,120.664,31.322,120.686);
);
out geom;
