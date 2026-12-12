package com.example.demo.placement;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Field;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;

import jakarta.persistence.Column;
import jakarta.persistence.Table;
import org.junit.jupiter.api.Test;

class OpportunityReferralMigrationDdlTest {
    @Test
    void migrationDefinesTheEntityTableColumnsAndTenantIndexes() throws Exception {
        Path migration = Path.of("migration", "add_opportunity_referrals.sql");
        assertThat(Files.exists(migration)).isTrue();
        String sql = Files.readString(migration).toLowerCase(Locale.ROOT);
        String table = OpportunityReferral.class.getAnnotation(Table.class).name();
        assertThat(sql).contains("create table if not exists " + table);
        for (Field field : OpportunityReferral.class.getDeclaredFields()) {
            if (field.isSynthetic() || java.lang.reflect.Modifier.isStatic(field.getModifiers())
                    || field.isAnnotationPresent(jakarta.persistence.Id.class)) continue;
            Column column = field.getAnnotation(Column.class);
            String name = column != null && !column.name().isBlank() ? column.name()
                    : field.getName().replaceAll("([a-z0-9])([A-Z])", "$1_$2").toLowerCase(Locale.ROOT);
            assertThat(sql).contains(name.toLowerCase(Locale.ROOT));
        }
        assertThat(sql).contains("idx_opportunity_referrals_university_status")
                .contains("idx_opportunity_referrals_student");
    }
}
