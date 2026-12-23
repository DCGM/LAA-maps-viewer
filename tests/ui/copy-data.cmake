# Fresh copy of the scoring data for one UI test: cmake -DSOURCE_DIR=... -DDATA_DIR=... -P copy-data.cmake
file(REMOVE_RECURSE ${DATA_DIR})
file(COPY ${SOURCE_DIR}/ DESTINATION ${DATA_DIR})
