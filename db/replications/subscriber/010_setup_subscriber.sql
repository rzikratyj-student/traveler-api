CREATE SUBSCRIPTION travel_sub
    CONNECTION 'host=postgres port=5432 dbname=travel_planner_prod user=replicator password=replicator_pass'
    PUBLICATION travel_pub;