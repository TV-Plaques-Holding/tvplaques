-- Add event form customization options for Dharma Assembly / Temple Event requests
ALTER TABLE events ADD COLUMN description TEXT NULL;
ALTER TABLE events ADD COLUMN allowed_types_json TEXT NULL;
ALTER TABLE events ADD COLUMN max_plaques_per_submission INTEGER NOT NULL DEFAULT 2;
