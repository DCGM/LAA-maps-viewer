cmake_minimum_required(VERSION 3.16)

project(viewer LANGUAGES CXX)

set(CMAKE_INCLUDE_CURRENT_DIR ON)

set(CMAKE_AUTOUIC ON)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_VERBOSE_MAKEFILE ON)
set(CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake")

include(GNUInstallDirs)
include(FeatureSummary)


find_package(Git QUIET REQUIRED)

execute_process(COMMAND
  "${GIT_EXECUTABLE}" describe --dirty --broken --always --tags
  WORKING_DIRECTORY "${CMAKE_SOURCE_DIR}"
  OUTPUT_VARIABLE GIT_VERSION
  ERROR_QUIET OUTPUT_STRIP_TRAILING_WHITESPACE
)

add_definitions( -DGIT_VERSION="${GIT_VERSION}" )

find_package(Qt6 COMPONENTS Core Quick Xml Widgets LinguistTools REQUIRED)
SET(RESOURCES viewer.qrc)

file(GLOB TS_FILES i18n/*.ts)

add_executable(viewer WIN32
  src/customnetworkaccessmanager.cpp
  src/filereader.cpp
  src/igc.cpp
  src/igcfiltered.cpp
  src/imagesaver.cpp
  src/main.cpp
  src/networkaccessmanagerfactory.cpp
  src/pdfwriter.cpp
  src/resultscreater.cpp
  src/uploader.cpp
  src/worker.cpp
  src/screenshotsteps.cpp
  viewer.rc
  ${RESOURCES}
  ${TS_FILES}
)

qt6_add_translation(QM_FILES ${TS_FILES}
    OPTIONS "-idbased")
add_custom_target(translations DEPENDS ${QM_FILES})
add_dependencies(viewer translations)

qt6_create_translation(QT_FILES "${CMAKE_SOURCE_DIR}"
    OPTIONS "-no-obsolete")

install(FILES ${QM_FILES}
    DESTINATION "${CMAKE_INSTALL_DATAROOTDIR}/viewer/i18n")

install(FILES "viewer.desktop"
    DESTINATION "${CMAKE_INSTALL_DATAROOTDIR}/applications")

install(FILES "images/viewer64.ico" "images/viewer64.png"
    DESTINATION "${CMAKE_INSTALL_DATAROOTDIR}/icons/hicolor/applications/64x64")

install(TARGETS viewer RUNTIME
        DESTINATION ${CMAKE_INSTALL_BINDIR})

target_compile_definitions(viewer
  PRIVATE $<$<OR:$<CONFIG:Debug>,$<CONFIG:RelWithDebInfo>>:QT_QML_DEBUG>)
target_link_libraries(viewer
  PRIVATE Qt6::Core Qt6::Gui Qt6::Quick Qt6::Widgets Qt6::Xml)

enable_testing()
find_package(Qt6 COMPONENTS Test Network REQUIRED)
add_executable(tst_igc
  tests/tst_igc.cpp
  src/igc.cpp
  src/igcfiltered.cpp
)
target_include_directories(tst_igc PRIVATE src)
target_link_libraries(tst_igc PRIVATE Qt6::Core Qt6::Qml Qt6::Test)
add_test(NAME tst_igc COMMAND tst_igc)

add_executable(tst_filereader
  tests/tst_filereader.cpp
  src/filereader.cpp
)
target_include_directories(tst_filereader PRIVATE src)
target_link_libraries(tst_filereader PRIVATE Qt6::Core Qt6::Test)
add_test(NAME tst_filereader COMMAND tst_filereader)

add_executable(tst_uploader
  tests/tst_uploader.cpp
  src/uploader.cpp
)
target_include_directories(tst_uploader PRIVATE src)
target_link_libraries(tst_uploader PRIVATE Qt6::Core Qt6::Network Qt6::Test)
add_test(NAME tst_uploader COMMAND tst_uploader)

# UI tests: the steps tests/ui/setup.steps.in (load a copy of the 2026 scoring data, Evaluate all), then the steps
# tests/ui/NAME.steps.in, with its own copy of the data and its own home folder. NO_SETUP: only the steps of the test.
# ALL_DEBUG: all debug categories, also those of Qt, so that a crash of the log handler at exit fails the test; they
# make a run with the setup 30 times slower. Not qt.text: it logs every character the app lays out.
# A QML error, a failed step or a paint message fails the test.
function(add_ui_test NAME)
    set(DATA_DIR ${CMAKE_CURRENT_BINARY_DIR}/ui-${NAME})
    set(HOME_DIR ${CMAKE_CURRENT_BINARY_DIR}/home-${NAME})
    set(SETUP "")
    set(LOGGING_RULES "viewer.paint.debug=false")
    if("ALL_DEBUG" IN_LIST ARGN)
        set(LOGGING_RULES "*.debug=true\\;qt.text.*.debug=false\\;viewer.paint.debug=false")
    endif()
    if(NOT "NO_SETUP" IN_LIST ARGN)
        file(READ ${CMAKE_CURRENT_SOURCE_DIR}/tests/ui/setup.steps.in SETUP)
    endif()
    file(READ ${CMAKE_CURRENT_SOURCE_DIR}/tests/ui/${NAME}.steps.in STEPS)
    string(CONFIGURE "${SETUP}${STEPS}" STEPS @ONLY)
    file(WRITE ${CMAKE_CURRENT_BINARY_DIR}/${NAME}.steps "${STEPS}")
    set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS
        ${CMAKE_CURRENT_SOURCE_DIR}/tests/ui/setup.steps.in ${CMAKE_CURRENT_SOURCE_DIR}/tests/ui/${NAME}.steps.in)

    add_test(NAME ui_${NAME}_data COMMAND ${CMAKE_COMMAND} -DSOURCE_DIR=${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/data/2026
             -DDATA_DIR=${DATA_DIR} -P ${CMAKE_CURRENT_SOURCE_DIR}/tests/ui/copy-data.cmake)
    set_tests_properties(ui_${NAME}_data PROPERTIES FIXTURES_SETUP ui_${NAME}_data)
    add_test(NAME ui_${NAME} COMMAND viewer)
    set_tests_properties(ui_${NAME} PROPERTIES
        FIXTURES_REQUIRED ui_${NAME}_data
        TIMEOUT 300
        ENVIRONMENT "QT_LOGGING_RULES=${LOGGING_RULES};QT_QPA_PLATFORM=offscreen;QSG_RENDER_LOOP=basic;LC_ALL=C.UTF-8;HOME=${HOME_DIR};XDG_DATA_HOME=${HOME_DIR}/.local/share;XDG_CONFIG_HOME=${HOME_DIR}/.config;VIEWER_SCREENSHOT_STEPS=${CMAKE_CURRENT_BINARY_DIR}/${NAME}.steps;VIEWER_SCREENSHOT_DIR=${CMAKE_CURRENT_BINARY_DIR}/screenshots"
        FAIL_REGULAR_EXPRESSION "is not installed;is not a type;unavailable;ReferenceError;TypeError;SyntaxError;Screenshot steps:;canvas-onPaint;canvas-print-onPaint;Update requested")
endfunction()

# A test server of the results API (tests/apiserver/), started for the tests that need it.
find_package(Python3 COMPONENTS Interpreter)
set(API_WORK_DIR ${CMAKE_CURRENT_BINARY_DIR}/apiserver)
set(API_FAIL_WORK_DIR ${CMAKE_CURRENT_BINARY_DIR}/apiserver-fail)
if(Python3_Interpreter_FOUND)
    add_test(NAME tst_apiserver COMMAND Python3::Interpreter -I ${CMAKE_CURRENT_SOURCE_DIR}/tests/apiserver/tst_apiserver.py
             ${CMAKE_CURRENT_BINARY_DIR}/apiserver-selftest)
    add_test(NAME apiserver_start COMMAND Python3::Interpreter -I ${CMAKE_CURRENT_SOURCE_DIR}/tests/apiserver/apiserver.py
             --background --timeout 600 --work ${API_WORK_DIR} --port-file ${API_WORK_DIR}/port)
    add_test(NAME apiserver_stop COMMAND Python3::Interpreter -I ${CMAKE_CURRENT_SOURCE_DIR}/tests/apiserver/apiserver.py
             --stop --work ${API_WORK_DIR})
    set_tests_properties(apiserver_start PROPERTIES FIXTURES_SETUP apiserver)
    set_tests_properties(apiserver_stop PROPERTIES FIXTURES_CLEANUP apiserver)
    # a second server whose upload of a file fails
    add_test(NAME apiserver_fail_start COMMAND Python3::Interpreter -I ${CMAKE_CURRENT_SOURCE_DIR}/tests/apiserver/apiserver.py
             --background --timeout 600 --work ${API_FAIL_WORK_DIR} --port-file ${API_FAIL_WORK_DIR}/port
             --fail /competitionFilesAjax.php=7)
    add_test(NAME apiserver_fail_stop COMMAND Python3::Interpreter -I ${CMAKE_CURRENT_SOURCE_DIR}/tests/apiserver/apiserver.py
             --stop --work ${API_FAIL_WORK_DIR})
    set_tests_properties(apiserver_fail_start PROPERTIES FIXTURES_SETUP apiserver_fail)
    set_tests_properties(apiserver_fail_stop PROPERTIES FIXTURES_CLEANUP apiserver_fail)
endif()

add_ui_test(evaluate_again)
add_ui_test(evaluate_in_code)
add_ui_test(safe_file_names)
add_ui_test(refresh_crew)
add_ui_test(start_window)
add_ui_test(igc_chooser)
if(UNIX)
    add_ui_test(igc_bad_file)
    add_test(NAME ui_igc_bad_file_files COMMAND ${CMAKE_COMMAND} -DSOURCE_DIR=${CMAKE_CURRENT_SOURCE_DIR}/tests/data
             -DDATA_DIR=${CMAKE_CURRENT_BINARY_DIR}/ui-igc_bad_file
             -P ${CMAKE_CURRENT_SOURCE_DIR}/tests/ui/igc-bad-files.cmake)
    set_tests_properties(ui_igc_bad_file_files PROPERTIES FIXTURES_REQUIRED ui_igc_bad_file_data
                         FIXTURES_SETUP ui_igc_bad_file_files)
    set_property(TEST ui_igc_bad_file APPEND PROPERTY FIXTURES_REQUIRED ui_igc_bad_file_files)
endif()
add_ui_test(damaged_track)
add_ui_test(results_tabs)
add_ui_test(clip_igc)
add_ui_test(selected_positions)
add_ui_test(wrong_direction)
add_ui_test(new_crew)
add_ui_test(manual_gate)
add_ui_test(save_request)
add_ui_test(other_category)
add_ui_test(start_time_sort)
add_ui_test(map_view)
add_ui_test(flight_events)
add_ui_test(settings_dialog)
add_ui_test(missing_igc)
add_ui_test(position_search)
add_ui_test(speed_section_edit)
add_ui_test(saved_points)
add_ui_test(manual_hit_html)
add_ui_test(crew_menu)
add_ui_test(category_types NO_SETUP ALL_DEBUG)
add_ui_test(take_off_confirm)
add_ui_test(table_keys)
add_ui_test(classify_no_write)
add_ui_test(keep_avatars)
add_ui_test(results_quote)
add_ui_test(summary_gates)
add_ui_test(crew_speed)
add_ui_test(settings)
add_ui_test(settings_server)
# known bugs Q12, Q13 of Agents/analysis/viewer-qt-review.md: enable each test with its fix
add_ui_test(settings_q12)
add_ui_test(settings_q13)
add_ui_test(unmatched_results)
add_ui_test(track_picture_scaled)
set_property(TEST ui_track_picture_scaled APPEND PROPERTY ENVIRONMENT "QT_SCALE_FACTOR=2")
add_ui_test(section_tabs)
add_ui_test(missing_track)
add_ui_test(print_map)
add_ui_test(manual_columns)
add_ui_test(center_button)
add_ui_test(gate_row_airplane)
add_ui_test(columns_once)
add_ui_test(table_last_row)
add_ui_test(refresh_crews)
add_ui_test(alt_chart_gates)
add_ui_test(gps_gaps)
add_test(NAME ui_gps_gaps_igc COMMAND ${CMAKE_COMMAND} -DDATA_DIR=${CMAKE_CURRENT_BINARY_DIR}/ui-gps_gaps
         -P ${CMAKE_CURRENT_SOURCE_DIR}/tests/ui/igc-gap.cmake)
set_tests_properties(ui_gps_gaps_igc PROPERTIES FIXTURES_REQUIRED ui_gps_gaps_data FIXTURES_SETUP ui_gps_gaps_igc)
set_property(TEST ui_gps_gaps APPEND PROPERTY FIXTURES_REQUIRED ui_gps_gaps_igc)
add_ui_test(table_click_no_flash)
add_ui_test(combo_lazy_popup)
add_ui_test(igc_chooser_background)
add_ui_test(exports)
if(Python3_Interpreter_FOUND)
    add_ui_test(api_download NO_SETUP)
    set_property(TEST ui_api_download APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    add_ui_test(upload)
    set_property(TEST ui_upload APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    add_ui_test(api_key_log)
    set_property(TEST ui_api_key_log APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    set_property(TEST ui_api_key_log APPEND PROPERTY FAIL_REGULAR_EXPRESSION "referee-key")
    add_ui_test(upload_error)
    set_property(TEST ui_upload_error APPEND PROPERTY FIXTURES_REQUIRED apiserver_fail)
    set_property(TEST ui_upload_error APPEND PROPERTY FAIL_REGULAR_EXPRESSION "callUploadFinish")
    add_ui_test(upload_close)
    set_property(TEST ui_upload_close APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    set_property(TEST ui_upload_close APPEND PROPERTY FAIL_REGULAR_EXPRESSION "callUploadFinish")
    add_ui_test(upload_results)
    set_property(TEST ui_upload_results APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    add_ui_test(api_upload)
    set_property(TEST ui_api_upload APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    # they upload to round 101: the init call of one deletes the files of the other
    set_property(TEST ui_upload ui_api_upload ui_api_key_log ui_upload_close ui_upload_results APPEND PROPERTY RESOURCE_LOCK
                 apiserver_round_101)
    add_ui_test(api_upload_readonly)
    set_property(TEST ui_api_upload_readonly APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    add_ui_test(api_online)
    set_property(TEST ui_api_online APPEND PROPERTY FIXTURES_REQUIRED apiserver)
    add_ui_test(api_refresh)
    set_property(TEST ui_api_refresh APPEND PROPERTY FIXTURES_REQUIRED apiserver)
endif()
add_ui_test(results_match)
add_ui_test(csv_quotes)
add_ui_test(gate_alt_default)
add_ui_test(text_altitude)
add_ui_test(wrong_photos)
add_ui_test(gate_edit_rounding)
add_ui_test(screenshots)
if(Python3_Interpreter_FOUND)
    add_ui_test(competition_browse NO_SETUP)
    set_property(TEST ui_competition_browse APPEND PROPERTY FIXTURES_REQUIRED apiserver)
endif()
add_ui_test(results_file_speed)


option(DEPLOY_QT_LIBRARIES "Deploy Qt libraries to executable path" OFF)
if(DEPLOY_QT_LIBRARIES)
    if(WIN32)
        include(DeployQt)
        windeployqt(viewer)
    elseif(APPLE)
        include(DeployQt)
        macdeployqt(viewer)
    endif()
endif()
 feature_summary(WHAT ALL FATAL_ON_MISSING_REQUIRED_PACKAGES)


# generate proper GUI program on specified platform
if(WIN32) # Check if we are on Windows
    if(MSVC) # Check if we are using the Visual Studio compiler
	set_target_properties(${PROJECT_NAME} PROPERTIES
	    WIN32_EXECUTABLE YES
	    LINK_FLAGS "/ENTRY:mainCRTStartup"
	)
    elseif(CMAKE_COMPILER_IS_GNUCXX)
	    # SET(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} -mwindows") # Not tested
    else()
	message(SEND_ERROR "You are using an unsupported Windows compiler! (Not MSVC or GCC)")
    endif(MSVC)
elseif(APPLE)
    set_target_properties(${PROJECT_NAME} PROPERTIES
	    MACOSX_BUNDLE YES
    )
elseif(UNIX)
    # Nothing special required
else()
    message(SEND_ERROR "You are on an unsupported platform! (Not Win32, Mac OS X or Unix)")
endif(WIN32)

# Scoring unit tests (src/qml/scoring.js), they need node.js
enable_testing()
find_program(NODE_EXECUTABLE node)
if(NODE_EXECUTABLE)
    add_test(NAME scoring_copies COMMAND ${NODE_EXECUTABLE} ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/check-copies.js)
    add_test(NAME scoring_corridor COMMAND ${NODE_EXECUTABLE} ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/corridor.js
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/data/2016/track.json)
    add_test(NAME scoring_wrong_direction COMMAND ${NODE_EXECUTABLE}
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/wrong-direction.js
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/data/2026 07:05:00 C-RAL1)
    add_test(NAME scoring_text_radius COMMAND ${NODE_EXECUTABLE}
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/text-radius.js
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/data/2026 07:05:00 C-RAL1)
    add_test(NAME scoring_turn_point COMMAND ${NODE_EXECUTABLE}
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/turn-point.js
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/data/2026 C-RAL1)
    add_test(NAME scoring_wrong_photos COMMAND ${NODE_EXECUTABLE} ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/wrong-photos.js)
    add_test(NAME scoring_flight_events COMMAND ${NODE_EXECUTABLE}
             ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/flight-events.js)
    foreach(DATA_SET 2016 2026)
        set(DATA_DIR ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/data/${DATA_SET})
        add_test(NAME scoring_${DATA_SET} COMMAND ${NODE_EXECUTABLE} ${CMAKE_CURRENT_SOURCE_DIR}/tests/scoring/run.js
                 ${DATA_DIR}/track.json ${DATA_DIR} ${DATA_DIR}/results.csv)
    endforeach()
else()
    message(STATUS "node not found: scoring tests are not added")
endif()
