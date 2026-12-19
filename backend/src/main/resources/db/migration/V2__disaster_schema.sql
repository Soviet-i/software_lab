CREATE TABLE region (
    code VARCHAR(12) NOT NULL,
    name VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (code)
);

CREATE TABLE source (
    code CHAR(3) NOT NULL,
    name VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (code)
);

CREATE TABLE carrier (
    code CHAR(1) NOT NULL,
    name VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (code)
);

CREATE TABLE disaster_class (
    code CHAR(1) NOT NULL,
    name VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (code)
);

CREATE TABLE disaster_subtype (
    class_code CHAR(1) NOT NULL,
    code CHAR(2) NOT NULL,
    name VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (class_code, code),
    FOREIGN KEY (class_code) REFERENCES disaster_class(code)
);

CREATE TABLE indicator (
    class_code CHAR(1) NOT NULL,
    code CHAR(3) NOT NULL,
    name VARCHAR(128) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (class_code, code),
    FOREIGN KEY (class_code) REFERENCES disaster_class(code)
);

CREATE TABLE quake_event (
    code CHAR(26) PRIMARY KEY,
    region_code CHAR(12) NOT NULL,
    occurred_at DATETIME NOT NULL,
    INDEX event_location (region_code, occurred_at)
);

CREATE TABLE disaster_data (
    code CHAR(36) PRIMARY KEY,
    event_code CHAR(26) NOT NULL,
    source_code CHAR(3) NOT NULL,
    carrier_code CHAR(1) NOT NULL,
    class_code CHAR(1) NOT NULL,
    subtype_code CHAR(2) NOT NULL,
    indicator_code CHAR(3) NOT NULL,
    content MEDIUMTEXT,
    collected_at DATETIME,
    received_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (event_code) REFERENCES quake_event(code),
    FOREIGN KEY (source_code) REFERENCES source(code),
    FOREIGN KEY (carrier_code) REFERENCES carrier(code),
    FOREIGN KEY (class_code, subtype_code) REFERENCES disaster_subtype(class_code, code),
    FOREIGN KEY (class_code, indicator_code) REFERENCES indicator(class_code, code),
    CHECK (code = CONCAT(event_code, source_code, carrier_code, class_code, subtype_code, indicator_code)),
    CHECK ((carrier_code = '0') = (content IS NOT NULL)),
    CHECK (expires_at > received_at),
    INDEX event_time (event_code, received_at),
    INDEX report_time (received_at, code),
    INDEX expiration (expires_at)
);

CREATE TABLE attachment (
    code CHAR(36) PRIMARY KEY,
    extension VARCHAR(5) NOT NULL,
    media_type VARCHAR(64) NOT NULL,
    data MEDIUMBLOB NOT NULL,
    byte_count INT GENERATED ALWAYS AS (OCTET_LENGTH(data)) STORED,
    FOREIGN KEY (code) REFERENCES disaster_data(code) ON DELETE CASCADE
);

CREATE TABLE app_user (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    role_name VARCHAR(32) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    role_version BIGINT NOT NULL DEFAULT 0
);
