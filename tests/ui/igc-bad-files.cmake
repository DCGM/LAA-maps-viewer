# IGC files the viewer cannot use, for ui_igc_bad_file:
# cmake -DSOURCE_DIR=<tests/data> -DDATA_DIR=... -P igc-bad-files.cmake
file(STRINGS ${SOURCE_DIR}/green-logger.igc HEADER REGEX "^[^B]")
list(JOIN HEADER "\n" HEADER)
file(WRITE ${DATA_DIR}/no-fixes.igc "${HEADER}\n")
file(WRITE ${DATA_DIR}/unreadable.igc "${HEADER}\n")
file(CHMOD ${DATA_DIR}/unreadable.igc PERMISSIONS OWNER_WRITE)
