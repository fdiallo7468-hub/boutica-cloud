import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";
import { DatabaseService } from "../../infrastructure/database/database";
import {
  businesses,
  businessActivities,
  businessMembers,
  businessModuleConfigurations,
  deviceSerials,
  expenses,
  payments,
  products,
  purchases,
  receivables,
  sales,
  variants,
  users,
} from "../../infrastructure/database/schema";
import {
  BUSINESS_MODULES,
  BUSINESS_SECTORS,
  BusinessSectorType,
  SECTOR_ACTIVITIES,
  validateActivitiesForSector,
} from "./business-taxonomy";
import {
  ModuleConfigItemDto,
  RegisterDeviceSerialDto,
  UpdateBusinessProfileDto,
} from "./dto/business.dto";

@Injectable()
export class BusinessService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Retourne la taxonomie commerciale complète (Secteurs, Activités, Modules disponibles).
   */
  getTaxonomy() {
    return {
      sectors: Object.values(BUSINESS_SECTORS),
      activitiesBySector: SECTOR_ACTIVITIES,
      modulesCatalogue: BUSINESS_MODULES,
    };
  }

  /**
   * Récupère le profil complet de l'entreprise, ses activités actives, sa configuration modulaire et ses membres.
   */
  async getBusinessProfile(businessId: string) {
    const [business] = await this.db.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, businessId));

    if (!business) {
      throw new NotFoundException("Entreprise introuvable");
    }

    // Récupération des activités
    const activityRows = await this.db.db
      .select()
      .from(businessActivities)
      .where(eq(businessActivities.businessId, businessId));

    // Récupération des configurations de modules
    const moduleRows = await this.db.db
      .select()
      .from(businessModuleConfigurations)
      .where(eq(businessModuleConfigurations.businessId, businessId));

    // Récupération des membres
    const memberRows = await this.db.db
      .select({
        membershipId: businessMembers.id,
        userId: businessMembers.userId,
        role: businessMembers.role,
        name: users.name,
        email: users.email,
        createdAt: businessMembers.createdAt,
      })
      .from(businessMembers)
      .innerJoin(users, eq(businessMembers.userId, users.id))
      .where(eq(businessMembers.businessId, businessId));

    const activeActivities = activityRows.filter((a) => a.isActive).map((a) => a.activity);
    const inactiveActivities = activityRows.filter((a) => !a.isActive).map((a) => a.activity);

    return {
      id: business.id,
      name: business.name,
      currency: business.currency,
      phone: business.phone,
      sector: business.sector as BusinessSectorType,
      address: business.address,
      createdAt: business.createdAt,
      updatedAt: business.updatedAt,
      activities: {
        active: activeActivities,
        inactive: inactiveActivities,
        all: activityRows,
      },
      modules: moduleRows.map((m) => ({
        module: m.module,
        isEnabled: m.isEnabled,
        settings: m.settings,
      })),
      members: memberRows,
    };
  }

  /**
   * Met à jour les informations de base de l'entreprise.
   */
  async updateBusinessProfile(businessId: string, dto: UpdateBusinessProfileDto) {
    const [existing] = await this.db.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, businessId));

    if (!existing) {
      throw new NotFoundException("Entreprise introuvable");
    }

    if (dto.sector !== undefined && dto.sector !== existing.sector) {
      const activeActivities = await this.db.db
        .select({ activity: businessActivities.activity })
        .from(businessActivities)
        .where(and(
          eq(businessActivities.businessId, businessId),
          eq(businessActivities.isActive, true),
        ));

      const activityValidation = validateActivitiesForSector(
        dto.sector,
        activeActivities.map((row) => row.activity),
      );
      if (!activityValidation.valid) {
        throw new BadRequestException(
          `Le changement de secteur rendrait ces activités incompatibles : ${activityValidation.invalidCodes.join(", ")}. Désactivez-les avant de changer de secteur.`,
        );
      }

      const enabledModules = await this.db.db
        .select({ module: businessModuleConfigurations.module })
        .from(businessModuleConfigurations)
        .where(and(
          eq(businessModuleConfigurations.businessId, businessId),
          eq(businessModuleConfigurations.isEnabled, true),
        ));

      const moduleByCode = new Map(BUSINESS_MODULES.map((definition) => [definition.code, definition] as const));
      const incompatibleModules = enabledModules
        .filter((row) => {
          const definition = moduleByCode.get(row.module);
          return !definition || (
            definition.sectorCompatibility !== "ALL" &&
            !definition.sectorCompatibility.includes(dto.sector!)
          );
        })
        .map((row) => row.module);

      if (incompatibleModules.length > 0) {
        throw new BadRequestException(
          `Le changement de secteur rendrait ces modules incompatibles : ${incompatibleModules.join(", ")}. Désactivez-les avant de changer de secteur.`,
        );
      }
    }

    const updates: Partial<typeof businesses.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (
      dto.currency !== undefined &&
      dto.currency.trim().toUpperCase() !== existing.currency
    ) {
      const [salesRows, purchaseRows, paymentRows, receivableRows, expenseRows] = await Promise.all([
        this.db.db.select({ id: sales.id }).from(sales).where(eq(sales.businessId, businessId)).limit(1),
        this.db.db.select({ id: purchases.id }).from(purchases).where(eq(purchases.businessId, businessId)).limit(1),
        this.db.db.select({ id: payments.id }).from(payments).where(eq(payments.businessId, businessId)).limit(1),
        this.db.db.select({ id: receivables.id }).from(receivables).where(eq(receivables.businessId, businessId)).limit(1),
        this.db.db.select({ id: expenses.id }).from(expenses).where(eq(expenses.businessId, businessId)).limit(1),
      ]);

      if (
        salesRows.length > 0 ||
        purchaseRows.length > 0 ||
        paymentRows.length > 0 ||
        receivableRows.length > 0 ||
        expenseRows.length > 0
      ) {
        throw new BadRequestException(
          "La devise ne peut plus être modifiée après la première opération commerciale ou financière. Les montants historiques doivent conserver leur devise d'origine.",
        );
      }
    }

    if (dto.name !== undefined) updates.name = dto.name.trim();
    if (dto.currency !== undefined) updates.currency = dto.currency.trim().toUpperCase();
    if (dto.phone !== undefined) updates.phone = dto.phone.trim();
    if (dto.address !== undefined) updates.address = dto.address.trim();
    if (dto.sector !== undefined) updates.sector = dto.sector;

    const [updated] = await this.db.db
      .update(businesses)
      .set(updates)
      .where(eq(businesses.id, businessId))
      .returning();

    return updated;
  }

  /**
   * Met à jour les activités commerciales de l'entreprise.
   * RÈGLE CRITIQUE DE CONSERVATION :
   * Ne supprime JAMAIS de ligne d'activité, de produit, de vente ou de stock.
   * Désactive (isActive = false) les activités retirées et active celles sélectionnées.
   */
  async updateBusinessActivities(businessId: string, selectedActivities: string[]) {
    const [business] = await this.db.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, businessId));

    if (!business) {
      throw new NotFoundException("Entreprise introuvable");
    }

    const sector = (business.sector as BusinessSectorType) || BUSINESS_SECTORS.QUINCAILLERIE;

    if (new Set(selectedActivities).size !== selectedActivities.length) {
      throw new BadRequestException("Une activité ne peut apparaître qu'une seule fois dans la requête");
    }

    // Validation de compatibilité avec le secteur de l'entreprise
    const validation = validateActivitiesForSector(sector, selectedActivities);
    if (!validation.valid) {
      throw new BadRequestException(
        `Les activités suivantes ne sont pas compatibles avec le secteur ${sector} : ${validation.invalidCodes.join(", ")}`,
      );
    }

    // Récupération des activités actuellement existantes en base
    const existingRows = await this.db.db
      .select()
      .from(businessActivities)
      .where(eq(businessActivities.businessId, businessId));

    const existingMap = new Map(existingRows.map((r) => [r.activity, r]));
    const selectedSet = new Set(selectedActivities);

    await this.db.db.transaction(async (tx) => {
      // 1. Mettre à jour les activités existantes (activer ou désactiver sans supprimer)
      for (const row of existingRows) {
        const shouldBeActive = selectedSet.has(row.activity);
        if (row.isActive !== shouldBeActive) {
          await tx
            .update(businessActivities)
            .set({ isActive: shouldBeActive, updatedAt: new Date() })
            .where(eq(businessActivities.id, row.id));
        }
      }

      // 2. Insérer les nouvelles activités sélectionnées qui n'existaient pas encore
      for (const act of selectedActivities) {
        if (!existingMap.has(act)) {
          await tx.insert(businessActivities).values({
            businessId,
            activity: act,
            isActive: true,
          });
        }
      }
    });

    const refreshed = await this.db.db
      .select()
      .from(businessActivities)
      .where(eq(businessActivities.businessId, businessId));

    return {
      success: true,
      businessId,
      sector,
      activeActivities: refreshed.filter((a) => a.isActive).map((a) => a.activity),
      inactiveActivities: refreshed.filter((a) => !a.isActive).map((a) => a.activity),
      allActivities: refreshed,
    };
  }

  /**
   * Configure ou active/désactive les modules fonctionnels de l'entreprise.
   * Préserve l'intégrité et l'historique complet sans perte de données.
   */
  async updateBusinessModules(businessId: string, modules: ModuleConfigItemDto[]) {
    const [business] = await this.db.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, businessId))
      .limit(1);

    if (!business) {
      throw new NotFoundException("Entreprise introuvable");
    }

    const moduleByCode = new Map(BUSINESS_MODULES.map((definition) => [definition.code, definition] as const));
    const submittedCodes = modules.map((item) => item.module);
    if (new Set(submittedCodes).size !== submittedCodes.length) {
      throw new BadRequestException("Un même module ne peut pas apparaître plusieurs fois dans la requête");
    }

    for (const item of modules) {
      const definition = moduleByCode.get(item.module);
      if (!definition) {
        throw new BadRequestException(`Module inconnu : ${item.module}`);
      }
      if (
        item.isEnabled &&
        definition.sectorCompatibility !== "ALL" &&
        !definition.sectorCompatibility.includes(business.sector as BusinessSectorType)
      ) {
        throw new BadRequestException(`Le module ${item.module} n'est pas compatible avec le secteur ${business.sector}`);
      }
    }

    // Apply the whole configuration atomically. The composite unique index is
    // the conflict target, so concurrent updates cannot create duplicate rows.
    await this.db.db.transaction(async (tx) => {
      for (const item of modules) {
        await tx
          .insert(businessModuleConfigurations)
          .values({
            businessId,
            module: item.module,
            isEnabled: item.isEnabled,
            settings: item.settings ?? {},
          })
          .onConflictDoUpdate({
            target: [
              businessModuleConfigurations.businessId,
              businessModuleConfigurations.module,
            ],
            set: {
              isEnabled: item.isEnabled,
              ...(item.settings !== undefined ? { settings: item.settings } : {}),
              updatedAt: new Date(),
            },
          });
      }
    });

    const refreshed = await this.db.db
      .select()
      .from(businessModuleConfigurations)
      .where(eq(businessModuleConfigurations.businessId, businessId));

    return {
      success: true,
      businessId,
      modules: refreshed.map((m) => ({
        module: m.module,
        isEnabled: m.isEnabled,
        settings: m.settings,
      })),
    };
  }

  /**
   * Traçabilité unitaire des numéros de série et IMEI (Électronique).
   */
  async getDeviceSerials(businessId: string, variantId?: string) {
    const filters = [eq(deviceSerials.businessId, businessId)];
    if (variantId) {
      filters.push(eq(deviceSerials.variantId, variantId));
    }

    return this.db.db
      .select()
      .from(deviceSerials)
      .where(and(...filters))
      .orderBy(desc(deviceSerials.createdAt));
  }

  async registerDeviceSerial(businessId: string, dto: RegisterDeviceSerialDto) {
    const serialNumber = dto.serialNumber?.trim() || null;
    const imei = dto.imei?.trim() || null;

    if (!serialNumber && !imei) {
      throw new BadRequestException('Un numéro de série ou un IMEI est obligatoire');
    }

    if (imei && !/^\d{15}$/.test(imei)) {
      throw new BadRequestException('Un IMEI doit contenir exactement 15 chiffres');
    }

    const [variant] = await this.db.db
      .select({
        id: variants.id,
        hasSerial: variants.hasSerial,
        hasImei: variants.hasImei,
      })
      .from(variants)
      .innerJoin(products, eq(variants.productId, products.id))
      .where(and(
        eq(variants.id, dto.variantId),
        eq(variants.businessId, businessId),
        eq(products.businessId, businessId),
      ))
      .limit(1);

    if (!variant) {
      throw new NotFoundException('Variante introuvable pour cette entreprise');
    }

    if (serialNumber && !variant.hasSerial) {
      throw new BadRequestException('Cette variante n’est pas configurée pour le suivi par numéro de série');
    }
    if (imei && !variant.hasImei) {
      throw new BadRequestException('Cette variante n’est pas configurée pour le suivi par IMEI');
    }
    if (variant.hasSerial && !serialNumber) {
      throw new BadRequestException('Le numéro de série est obligatoire pour cette variante');
    }
    if (variant.hasImei && !imei) {
      throw new BadRequestException('L’IMEI est obligatoire pour cette variante');
    }

    try {
      const [created] = await this.db.db
        .insert(deviceSerials)
        .values({
          businessId,
          variantId: variant.id,
          serialNumber,
          imei,
          warrantyMonths: dto.warrantyMonths ?? 0,
          notes: dto.notes?.trim() || null,
          status: 'IN_STOCK',
        })
        .returning();

      return created;
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
        throw new ConflictException('Ce numéro de série ou IMEI est déjà enregistré dans cette entreprise');
      }
      throw error;
    }
  }
}
