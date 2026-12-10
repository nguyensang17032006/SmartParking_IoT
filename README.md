# SmartParking_IoT

## Face recognition storage

The backend stores face embeddings and their user IDs/names in persistent ChromaDB at
`smart_parking_backend/data/chroma`. This directory is excluded from Git and must be
kept on persistent storage when deploying the backend. Existing embeddings in Supabase
are not migrated automatically; users need to register their faces again to populate
ChromaDB. Supabase remains in use by the mobile app for authentication, image storage,
and the profile image path.
