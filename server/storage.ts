// @ts-nocheck
import type { PaymentProof } from "./commissionPaymentProof";
import { randomUUID, createHash } from "crypto";
import { annualCourtesyExpiry } from "./invitationWelcomePromo";
import { assertTargetReviewMutable, externalProposalReviewNote, type ExternalProposalReview } from "./targetReviewTransitions";
import { buildOfferCommissionDocument } from "./offerCommissionAcceptance";
import catalog from "./legalDocumentCatalog.json";
import {
  getApprovedLegalDocument,
  FORMALIZATION_OTP_EXPIRATION_MS,
  FORMALIZATION_OTP_COOLDOWN_MS,
  FORMALIZATION_OTP_MAX_ATTEMPTS,
  FORMALIZATION_OTP_MAX_REQUESTS_PER_WINDOW,
  FORMALIZATION_OTP_WINDOW_MS,
  getActiveFormalizationDocument,
  validateFormalizationConfirmation,
  generateOtpCode,
  hashOtpCode,
  verifyOtpCode,
} from "./legalDocuments";
import {
  isRoleSubjectToFormalization,
  getRequiredFormalizationDocuments,
  buildPersonalizedAgreement,
  derivePersonalizedAgreementData,
  validateCompanyAgreementIdentity,
  hasCompanyAgreementIdentityDrift,
  type PersonalizedAgreementData,
  type PersonalizedDocumentSnapshot,
} from "../shared/legalDocuments";
import {

  users,
  clients,
  credits,
  financialInstitutions,
  financialInstitutionRequests,
  commissions,
  notifications,
  documents,
  tenants,
  tenantMembers,
  type User,
  type UpsertUser,
  type Client,
  type InsertClient,
  type Credit,
  type InsertCredit,
  type FinancialInstitution,
  type InsertFinancialInstitution,
  type FinancialInstitutionRequest,
  type InsertFinancialInstitutionRequest,
  type Commission,
  type InsertCommission,
  type CommissionAuditLog,
  type InsertCommissionAuditLog,
  type Notification,
  type InsertNotification,
  type Document,
  type InsertDocument,
  type Tenant,
  type InsertTenant,
  type TenantMember,
  type InsertTenantMember,
  type TenantMemberWithUser,
  type TenantMemberRole,
  type ProductVariable,
  type InsertProductVariable,
  type ProductTemplate,
  type InsertProductTemplate,
  type InstitutionProduct,
  type InsertInstitutionProduct,
  type InstitutionProductWithTemplate,
  type Product,
  type InsertProduct,
  type ProductRequest,
  type InsertProductRequest,
  type CreditSubmissionRequest,
  type InsertCreditSubmissionRequest,
  type CreditSubmissionTarget,
  type InsertCreditSubmissionTarget,
  type ClientCreditHistory,
  type InsertClientCreditHistory,
  type InsertBankAnalysisReport,
  type BankAnalysisReport,
  type PromoCode,
  type InsertPromoCode,
  type PromoRedemption,
  type InsertPromoRedemption,
  type UserOperationalStatus,
  userStatusRequests,
  type UserStatusRequest,
  type UserStatusRequestStatus,
  type UserStatusRequestAction,
  legalDocumentVersions,
  legalAcceptances,
  formalizationOtpRequests,
  type LegalDocumentVersionDb,
  type InsertLegalDocumentVersionDb,
  type LegalAcceptance,
  type InsertLegalAcceptance,
  type FormalizationOtpRequest,
  type InstitutionProductVersion,
  type InsertInstitutionProductVersion,
  type FinancialInstitutionOffer,
  type FinancialInstitutionOfferVersion,
  type InsertFinancialInstitutionOffer,
  type InsertFinancialInstitutionOfferVersion,
  type FinancialInstitutionOfferWithVersion,
} from "../shared/schema";
import {
  computeInstitutionProductVersionHash,
  computeOfferVersionHash,
  validateMinimumPublishConditions,
  validateOfferVersionParameters,
  isOfferEligibleForRequests,
} from "./offerVersionService";


type NotificationInput = InsertNotification & {
  relatedEntityType?: string;
  relatedEntityId?: string;
  metadata?: unknown;
};


export interface InvitationActivationInput {
  userId: string;
  token: string;
  passwordHash: string;
  ipAddress: string | null;
  userAgent: string;
  termsDoc: { id: string; document: string; version: string; contentSha256: string };
  privacyDoc: { id: string; document: string; version: string; contentSha256: string };
}

export interface FormalizationDocumentItem {
  id: string;
  document: string;
  title: string;
  version: string;
  content: string;
  contentSha256: string;
  effectiveAt?: string | Date | null;
  isPrivate: boolean;
  personalized?: boolean;
  incorporatedData?: any;
}

export interface FormalizationDocumentsResult {
  requiresFormalization: boolean;
  isFormalized: boolean;
  message?: string;
  user?: {
    id: string;
    email: string;
    name?: string;
    role: string;
  };
  requiredDocuments?: string[];
  documents: FormalizationDocumentItem[];
}

export interface FormalizationStatusResult {
  requiresFormalization: boolean;
  isFormalized: boolean;
  formalizedAt?: Date | null;
  requiredDocuments: string[];
  acceptedDocuments: string[];
}

export interface CreateFormalizationOtpResult {
  success: boolean;
  statusCode: number;
  error?: string;
  resendAvailableAt?: Date;
  otp?: FormalizationOtpRequest;
  rawCode?: string;
  documentsForEmail?: Array<{ title: string; version: string }>;
}

export interface VerifyFormalizationOtpResult {
  success: boolean;
  statusCode: number;
  error?: string;
  remainingAttempts?: number;
  requiresRestart?: boolean;
  acceptances?: LegalAcceptance[];
  snapshots?: PersonalizedDocumentSnapshot[];
}

export interface IStorage {
  // Bank analysis report operations
  createBankAnalysisReport(report: InsertBankAnalysisReport): Promise<BankAnalysisReport>;
  getBankAnalysisReportById(id: string): Promise<BankAnalysisReport | undefined>;
  getBankAnalysisReportsByClient(clientId: string): Promise<BankAnalysisReport[]>;

  // User operations (mandatory for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getAllUsers(): Promise<User[]>;
  createUser(userData: UpsertUser): Promise<User>;
  createLocalUser(userData: { email: string; password: string; firstName: string; lastName: string; authMethod: string; role: string; masterBrokerId?: string; referralCode?: string }): Promise<User>;
  upsertUser(user: UpsertUser & { id: string }, replitId?: string): Promise<User>;
  updateUser(id: string, userData: Partial<UpsertUser>): Promise<User | undefined>;
  /** COM-27: one PostgreSQL commit for current network rates and immutable rate version. */
  updateNetworkRatesWithVersionAtomic?(params: {
    masterBrokerId: string;
    newRates: Record<string, any>;
    changedBy: string;
  }): Promise<{
    changed: boolean;
    rates: Record<string, any>;
    version: import("./commercialTermsService").NetworkRatesVersionData | null;
  }>;

  getUsersByMasterBroker(masterBrokerId: string): Promise<User[]>;
  setPasswordResetToken(userId: string, token: string, expiry: Date): Promise<void>;
  getUserByResetToken(token: string): Promise<User | undefined>;
  clearPasswordResetToken(userId: string): Promise<void>;
  updateUserPassword(userId: string, hashedPassword: string): Promise<void>;
  completeInvitationActivation(params: InvitationActivationInput): Promise<LegalAcceptance[]>;
  updateUserOperationalStatus(params: {
    userId: string;
    targetStatus: UserOperationalStatus;
    changedBy: string;
    reason: string;
    notes?: string;
  }): Promise<User>;
  createCommercialAuditLog(logData: any): Promise<any>;
  getCommercialAuditLogs(filters?: { entityType?: string; entityId?: string; limit?: number; offset?: number }): Promise<any[]>;
  createUserStatusRequest(data: {
    requesterId: string;
    targetUserId: string;
    requestedStatus: UserStatusRequestAction;
    reason: string;
    notes?: string;
  }): Promise<UserStatusRequest>;
  getUserStatusRequest(id: string): Promise<UserStatusRequest | undefined>;
  getUserStatusRequests(filters?: {
    requesterId?: string;
    targetUserId?: string;
    status?: UserStatusRequestStatus;
  }): Promise<(UserStatusRequest & { requester?: User; targetUser?: User; reviewer?: User })[]>;
  hasPendingStatusRequest(params: {
    requesterId: string;
    targetUserId: string;
    requestedStatus: UserStatusRequestAction;
  }): Promise<boolean>;
  resolveUserStatusRequest(params: {
    requestId: string;
    resolution: 'approved' | 'rejected';
    reviewedBy: string;
    reviewNotes?: string;
  }): Promise<UserStatusRequest>;

  // Client operations
  getClients(filters?: string | { brokerId?: string; tenantId?: string; tenantIds?: string[] }): Promise<Client[]>;
  getClient(id: string): Promise<Client | undefined>;
  createClient(client: InsertClient, options?: { initialRelationshipValidityDays?: number }): Promise<Client>;
  updateClient(id: string, client: Partial<InsertClient>): Promise<Client | undefined>;
  deleteClient(id: string): Promise<boolean>;

  // Client Credit History operations
  createClientCreditHistory(historyData: InsertClientCreditHistory): Promise<ClientCreditHistory>;
  getClientCreditHistories(clientId: string): Promise<ClientCreditHistory[]>;

  // Credit operations
  getCredits(filters?: { brokerId?: string; clientId?: string; status?: string; statuses?: string[]; from?: Date; to?: Date; tenantId?: string; tenantIds?: string[] }): Promise<Credit[]>;
  getCredit(id: string): Promise<Credit | undefined>;
  createCredit(credit: InsertCredit): Promise<Credit>;
  updateCredit(id: string, credit: Partial<InsertCredit>): Promise<Credit | undefined>;
  getCreditsByStatus(status: string): Promise<Credit[]>;
  getExpiringCredits(days: number): Promise<Credit[]>;
  countCreditsByStatus(filters: { brokerId?: string; masterBrokerId?: string; includeNetwork?: boolean; statuses?: string[] }): Promise<number>;
  sumCreditAmounts(filters: { brokerId?: string; masterBrokerId?: string; includeNetwork?: boolean; statuses?: string[]; from?: Date; to?: Date }): Promise<string>;

  // Financial Institution operations
  getFinancialInstitutions(): Promise<FinancialInstitution[]>;
  getFinancialInstitution(id: string): Promise<FinancialInstitution | undefined>;
  createFinancialInstitution(institution: InsertFinancialInstitution): Promise<FinancialInstitution>;
  updateFinancialInstitution(id: string, institution: Partial<InsertFinancialInstitution>): Promise<FinancialInstitution | undefined>;
  deleteFinancialInstitution(id: string): Promise<boolean>;

  // Commission operations
  getCommission(id: string): Promise<Commission | undefined>;
  getCommissions(filters?: {
    brokerId?: string;
    masterBrokerId?: string;
    includeNetwork?: boolean;
    status?: string;
    statuses?: string[];
    from?: Date;
    to?: Date;
    tenantId?: string;
    tenantIds?: string[];
    creditId?: string;
    idempotencyKey?: string;
  } | string): Promise<Commission[]>;
  createCommission(commission: InsertCommission): Promise<Commission>;
  updateCommission(id: string, commission: Partial<Commission>): Promise<Commission | undefined>;
  transitionCommissionStatus(
    id: string,
    fromStatuses: string[],
    toStatus: string,
    additionalUpdates?: Partial<Commission>
  ): Promise<Commission | null>;
  createCommissionAuditLog(logData: InsertCommissionAuditLog): Promise<CommissionAuditLog>;
  /**
   * OPE-06: winner selection atomically creates or reuses exactly one credit
   * for this target. The target and immutable commercial snapshot commit together.
   */
  selectWinningTargetAtomic?(params: {
    targetId: string;
    requestId: string;
    expectedProposal: CreditSubmissionTarget["institutionProposal"];
    newCredit: InsertCredit & { id: string };
  }): Promise<{
    target: CreditSubmissionTarget;
    credit: Credit;
    alreadySelected: boolean;
  }>;

  /** Atomic winner-target confirmation, including creating and linking a missing credit. */
  confirmTargetDisbursementAtomic?(params: {
    targetId: string;
    requestId: string;
    expectedTargetProposal: CreditSubmissionTarget["institutionProposal"];
    expectedBrokerId: string;
    expectedOriginMasterBrokerId: string | null;
    newCredit?: InsertCredit & { id: string };
    expectedProposal: Credit["finalProposal"];
    expectedAmount: string;
    confirmedAmount: number;
    dispersalIndex: number;
    commission: InsertCommission;
    performedBy: string;
    actorEmail?: string | null;
    notes?: string | null;
    idempotencyKey?: string | null;
  }): Promise<{
    target: CreditSubmissionTarget;
    credit: Credit;
    commission: Commission;
    alreadyConfirmed: boolean;
  }>;

  /** Atomic PostgreSQL settlement: status, bank reference and audit are committed together. */
  /** PostgreSQL credit-confirmation unit of work: one credit lock, commission, audit, tranche. */
  confirmCreditDisbursementAtomic?(params: {
    creditId: string;
    expectedProposal: Credit["finalProposal"];
    expectedAmount: string;
    confirmedAmount: number;
    dispersalIndex: number;
    commission: InsertCommission;
    performedBy: string;
    actorEmail?: string | null;
    notes?: string | null;
    idempotencyKey?: string | null;
  }): Promise<{ credit: Credit; commission: Commission; alreadyConfirmed: boolean }>;
  recordManualCommissionPayment?(params: {
    commissionId: string;
    expected: Commission;
    updates: Partial<Commission>;
    audit: InsertCommissionAuditLog;
    proof: PaymentProof;
  }): Promise<{ commission: Commission; alreadyPaid: boolean }>;
  getCommissionAuditLogs(commissionId: string): Promise<CommissionAuditLog[]>;

  // Notification operations
  getNotifications(userId: string): Promise<Notification[]>;
  createNotification(notification: NotificationInput): Promise<Notification>;
  markNotificationAsRead(id: string, userId: string): Promise<boolean>;
  getUnreadNotificationCount(userId: string): Promise<number>;

  // Document operations
  getDocuments(filters?: { clientId?: string; creditId?: string; brokerId?: string; tenantId?: string; tenantIds?: string[] }): Promise<Document[]>;
  getDocument(id: string): Promise<Document | undefined>;
  createDocument(document: InsertDocument): Promise<Document>;
  updateDocument(id: string, document: Partial<InsertDocument>): Promise<Document | undefined>;
  deleteDocument(id: string): Promise<boolean>;

  // Tenant operations
  getTenants(): Promise<Tenant[]>;
  getTenant(id: string): Promise<Tenant | undefined>;
  getTenantBySlug(slug: string): Promise<Tenant | undefined>;
  createTenant(tenant: InsertTenant): Promise<Tenant>;
  updateTenant(id: string, tenant: Partial<InsertTenant>): Promise<Tenant | undefined>;
  deleteTenant(id: string): Promise<boolean>;
  getTenantsByParent(parentTenantId: string): Promise<Tenant[]>;

  // Tenant Member operations
  getTenantMembers(tenantId?: string): Promise<TenantMember[]>;
  getTenantMember(id: string): Promise<TenantMember | undefined>;
  createTenantMember(tenantMember: InsertTenantMember): Promise<TenantMember>;
  updateTenantMember(id: string, tenantMember: Partial<InsertTenantMember>): Promise<TenantMember | undefined>;
  deleteTenantMember(id: string): Promise<boolean>;
  getTenantMembersByUser(userId: string): Promise<TenantMember[]>;
  getUserTenantMembership(userId: string, tenantId: string): Promise<TenantMember | undefined>;

  // Organization Member operations (Multi-user Block 3)
  getTenantMembersWithUsers(tenantId: string): Promise<TenantMemberWithUser[]>;
  getTenantMemberWithUser(tenantId: string, memberId: string): Promise<TenantMemberWithUser | undefined>;
  createTenantMemberWithUser(params: {
    tenantId: string;
    email: string;
    firstName: string;
    lastName: string;
    internalRole: TenantMemberRole;
    userRole: string;
    canOriginate?: boolean;
    masterBrokerId?: string | null;
    customRoleTitle?: string | null;
    permissions?: unknown;
    password?: string | null;
    authMethod?: string;
    resetToken?: string | null;
    resetTokenExpiry?: Date | null;
  }): Promise<{ user: User; member: TenantMember }>;
  countActiveOwners(tenantId: string): Promise<number>;
  deactivateTenantMember(tenantId: string, memberId: string): Promise<{ member: TenantMember; userDeactivatedGlobally: boolean }>;
  activateTenantMember(tenantId: string, memberId: string): Promise<{ member: TenantMember }>;

  // Product Variables operations
  getProductVariables(): Promise<ProductVariable[]>;
  getProductVariable(id: string): Promise<ProductVariable | undefined>;
  getProductVariableByName(name: string): Promise<ProductVariable | undefined>;
  createProductVariable(variableData: InsertProductVariable): Promise<ProductVariable>;
  updateProductVariable(id: string, variableData: Partial<InsertProductVariable>): Promise<ProductVariable | undefined>;
  deleteProductVariable(id: string): Promise<boolean>;

  // Product Templates operations
  getProductTemplates(): Promise<ProductTemplate[]>;
  getProductTemplate(id: string): Promise<ProductTemplate | undefined>;
  createProductTemplate(templateData: InsertProductTemplate): Promise<ProductTemplate>;
  updateProductTemplate(id: string, templateData: Partial<InsertProductTemplate>): Promise<ProductTemplate | undefined>;
  deleteProductTemplate(id: string): Promise<boolean>;

  // Institution Products (Canonical Offer Catalog) operations (Bloque A1 / Corrección A1.1)
  getPublishedInstitutionProductsForMatching?(templateId?: string): Promise<Array<{product: Pick<InstitutionProduct, "id" | "name" | "customName" | "institutionId" | "templateId" | "productType" | "status" | "isActive" | "currentVersionNumber" | "targetProfiles">; version: InstitutionProductVersion; institution: Pick<FinancialInstitution, "id" | "name" | "isActive">}>>;
  getInstitutionProducts(institutionId?: string): Promise<InstitutionProductWithTemplate[]>;
  getInstitutionProduct(id: string): Promise<InstitutionProduct | undefined>;
  getInstitutionProductsByTemplate(templateId: string): Promise<InstitutionProduct[]>;
  createInstitutionProduct(
    productData: InsertInstitutionProduct,
    initialVersion?: Partial<InsertInstitutionProductVersion>
  ): Promise<InstitutionProduct>;
  updateInstitutionProduct(id: string, productData: Partial<InsertInstitutionProduct>): Promise<InstitutionProduct | undefined>;
  deleteInstitutionProduct(id: string): Promise<boolean>;

  // Canonical Versioning operations (Bloque A1.1)
  getInstitutionProductVersions(productId: string): Promise<InstitutionProductVersion[]>;
  getInstitutionProductVersion(id: string): Promise<InstitutionProductVersion | undefined>;
  getActiveInstitutionProductVersion(productId: string): Promise<InstitutionProductVersion | undefined>;
  createInstitutionProductDraftVersion(
    productId: string,
    versionData: Partial<InsertInstitutionProductVersion> & { changeReason?: string }
  ): Promise<InstitutionProductVersion>;
  publishInstitutionProductVersion(
    productId: string,
    versionId: string,
    options?: { publishedBy?: string; changeReason?: string; expectedVersionHash?: string }
  ): Promise<InstitutionProductVersion>;
  updateInstitutionProductDraftVersion(
    productId: string,
    versionId: string,
    versionData: Partial<InsertInstitutionProductVersion>
  ): Promise<InstitutionProductVersion>;
  updateInstitutionProductDraftAndParent(
    productId: string,
    versionId: string,
    versionData: Partial<InsertInstitutionProductVersion>,
    productData?: Partial<InsertInstitutionProduct>
  ): Promise<{ product: InstitutionProduct; version: InstitutionProductVersion }>;
  deleteInstitutionProductVersion(id: string): Promise<boolean>;

  // Financial Institution Offers aliases (Retrocompatibilidad total con Bloque A1)
  getOffers(options?: { institutionId?: string; productType?: string; status?: string; isActive?: boolean }): Promise<FinancialInstitutionOffer[]>;
  getOffer(id: string): Promise<FinancialInstitutionOffer | undefined>;
  getOffersByInstitution(institutionId: string, options?: { includeInactive?: boolean }): Promise<FinancialInstitutionOffer[]>;
  getOffersByProductType(institutionId: string, productType: string): Promise<FinancialInstitutionOffer[]>;
  createOffer(
    offerData: InsertFinancialInstitutionOffer & { name?: string },
    initialVersion?: Partial<InsertFinancialInstitutionOfferVersion>
  ): Promise<{ offer: FinancialInstitutionOffer; version: FinancialInstitutionOfferVersion }>;
  updateOffer(id: string, offerData: Partial<InsertFinancialInstitutionOffer>): Promise<FinancialInstitutionOffer | undefined>;
  deleteOffer(id: string): Promise<boolean>;
  getOfferVersions(offerId: string): Promise<FinancialInstitutionOfferVersion[]>;
  getOfferVersion(id: string): Promise<FinancialInstitutionOfferVersion | undefined>;
  getActiveOfferVersion(offerId: string): Promise<FinancialInstitutionOfferVersion | undefined>;
  createOfferVersion(
    offerId: string,
    versionData: Partial<InsertFinancialInstitutionOfferVersion> & { changeReason?: string }
  ): Promise<FinancialInstitutionOfferVersion>;
  updateOfferDraftVersion(
    offerId: string,
    versionId: string,
    versionData: Partial<InsertFinancialInstitutionOfferVersion>
  ): Promise<FinancialInstitutionOfferVersion>;
  updateOfferDraftAndParent(
    offerId: string,
    versionId: string,
    versionData: Partial<InsertFinancialInstitutionOfferVersion>,
    offerData?: Partial<InsertFinancialInstitutionOffer>
  ): Promise<{ offer: FinancialInstitutionOffer; version: FinancialInstitutionOfferVersion }>;
  publishOfferVersion(
    offerId: string,
    versionId: string,
    options?: { publishedBy?: string; changeReason?: string; expectedVersionHash?: string }
  ): Promise<FinancialInstitutionOfferVersion>;
  deleteOfferVersion(id: string): Promise<boolean>;
  supersedeOfferVersion(offerId: string, oldVersionNumber: number, supersededAt?: Date): Promise<boolean>;

  // Products operations (simplified - LEGACY)
  getProducts(institutionId?: string): Promise<Product[]>;
  getProduct(id: string): Promise<Product | undefined>;
  createProduct(productData: InsertProduct): Promise<Product>;
  updateProduct(id: string, productData: Partial<InsertProduct>): Promise<Product | undefined>;
  deleteProduct(id: string): Promise<boolean>;

  // Product Requests operations
  getProductRequests(filters?: { status?: string; requestedBy?: string }): Promise<ProductRequest[]>;
  getProductRequest(id: string): Promise<ProductRequest | undefined>;
  createProductRequest(requestData: InsertProductRequest): Promise<ProductRequest>;
  updateProductRequest(id: string, requestData: Partial<InsertProductRequest>): Promise<ProductRequest | undefined>;
  deleteProductRequest(id: string): Promise<boolean>;

  // Financial Institution Requests operations (broker requests to add new institutions)
  getFinancialInstitutionRequests(filters?: { status?: string; brokerId?: string }): Promise<FinancialInstitutionRequest[]>;
  getFinancialInstitutionRequest(id: string): Promise<FinancialInstitutionRequest | undefined>;
  createFinancialInstitutionRequest(requestData: InsertFinancialInstitutionRequest): Promise<FinancialInstitutionRequest>;
  updateFinancialInstitutionRequest(id: string, requestData: Partial<FinancialInstitutionRequest>): Promise<FinancialInstitutionRequest | undefined>;

  // Credit Submission Requests operations (broker → admin approval flow)
  getCreditSubmissionRequests(filters?: { status?: string; brokerId?: string; brokerIds?: string[]; clientId?: string; tenantId?: string; tenantIds?: string[] }): Promise<CreditSubmissionRequest[]>;
  getCreditSubmissionRequest(id: string): Promise<CreditSubmissionRequest | undefined>;
  createCreditSubmissionRequest(requestData: InsertCreditSubmissionRequest): Promise<CreditSubmissionRequest>;
  updateCreditSubmissionRequest(id: string, requestData: Partial<InsertCreditSubmissionRequest>): Promise<CreditSubmissionRequest | undefined>;

  // Credit Submission Targets operations (per-institution approval)
  getCreditSubmissionTargets(filters?: { requestId?: string; status?: string; financialInstitutionId?: string }): Promise<CreditSubmissionTarget[]>;
  getCreditSubmissionTarget(id: string): Promise<CreditSubmissionTarget | undefined>;
  getCreditSubmissionTargetByCreditId(creditId: string): Promise<CreditSubmissionTarget | undefined>;
  getCreditSubmissionTargetsByRequest(requestId: string): Promise<CreditSubmissionTarget[]>;
  createCreditSubmissionTarget(targetData: InsertCreditSubmissionTarget): Promise<CreditSubmissionTarget>;
  updateCreditSubmissionTarget(id: string, targetData: Partial<InsertCreditSubmissionTarget>, externalReview?: ExternalProposalReview): Promise<CreditSubmissionTarget | undefined>;
  approveCreditSubmissionTarget(targetId: string, adminId: string, adminNotes?: string, details?: string): Promise<CreditSubmissionTarget | undefined>;
  rejectCreditSubmissionTarget(targetId: string, adminId: string, adminNotes?: string): Promise<CreditSubmissionTarget | undefined>;
  returnCreditSubmissionTargetToBroker(targetId: string, adminId: string, details?: string, adminNotes?: string): Promise<CreditSubmissionTarget | undefined>;

  // Bloque 11: Real Transactional Mortgage Lead creation
  createMortgageLeadTransactional(params: {
    clientData?: InsertClient;
    clientId?: string;
    submissionData: Omit<InsertCreditSubmissionRequest, 'clientId'>;
    financialInstitutionIds?: string[];
    initialRelationshipValidityDays?: number;
  }): Promise<{
    client: Client;
    submission: CreditSubmissionRequest;
    targets: CreditSubmissionTarget[];
  }>;

  // Promo codes & redemptions operations (Bloque 10)
  getPromoCodes(filters?: { isActive?: boolean; targetScope?: string }): Promise<PromoCode[]>;
  getPromoCode(id: string): Promise<PromoCode | undefined>;
  getPromoCodeByCode(code: string): Promise<PromoCode | undefined>;
  createPromoCode(data: InsertPromoCode & { createdBy?: string }): Promise<PromoCode>;
  updatePromoCode(id: string, data: Partial<InsertPromoCode> & { currentUses?: number; isActive?: boolean }): Promise<PromoCode | undefined>;
  getPromoRedemptions(filters?: { promoCodeId?: string; userId?: string; tenantId?: string }): Promise<PromoRedemption[]>;
  getPromoRedemption(id: string): Promise<PromoRedemption | undefined>;
  createPromoRedemption(data: InsertPromoRedemption): Promise<PromoRedemption>;
  getUserActiveRedemption(userId: string): Promise<{ redemption: PromoRedemption; promoCode: PromoCode } | undefined>;
  updateUserAccessStatus(userId: string, accessStatus: string, expiresAt?: Date | null, notes?: string | null, activePromoId?: string | null): Promise<User | undefined>;
  updateTenantAccessStatus(tenantId: string, accessStatus: string, expiresAt?: Date | null): Promise<Tenant | undefined>;

  // Legal document versions & acceptances (Bloque 2)
  getLegalDocumentVersions(): Promise<LegalDocumentVersionDb[]>;
  getLegalDocumentVersion(id: string): Promise<LegalDocumentVersionDb | undefined>;
  createLegalDocumentVersion(version: InsertLegalDocumentVersionDb): Promise<LegalDocumentVersionDb>;
  getLegalAcceptancesByUser(userId: string): Promise<LegalAcceptance[]>;
  /** Batch read for Super Admin legal overview; no user-specific evidence is exposed here. */
  getLegalAcceptancesForUsers(userIds: string[]): Promise<Pick<LegalAcceptance, "userId" | "document" | "version" | "acceptedAt">[]>;
  createLegalAcceptance(acceptance: InsertLegalAcceptance): Promise<LegalAcceptance>;
  registerUserWithLegalEvidence(params: {
    userData: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      authMethod: string;
      role: string;
      masterBrokerId?: string;
      referralCode?: string;
    };
    evidence: {
      ipAddress: string | null;
      userAgent: string;
      termsDoc: {
        id: string;
        document: string;
        version: string;
        contentSha256: string;
      };
      privacyDoc: {
        id: string;
        document: string;
        version: string;
        contentSha256: string;
      };
    };
  }): Promise<{ user: User; acceptances: LegalAcceptance[]; tenant: Tenant; member: TenantMember }>;
  getLegalAcceptanceById(id: string): Promise<LegalAcceptance | undefined>;
  getPersonalizedAgreementSnapshot(acceptanceId: string): Promise<PersonalizedDocumentSnapshot | undefined>;

  // Formalization OTP and Legal Agreement (Bloque 3B)
  getFormalizationDocuments(userId: string): Promise<FormalizationDocumentsResult>;
  getFormalizationStatus(userId: string): Promise<FormalizationStatusResult>;
  createOrResendFormalizationOtp(params: {
    userId: string;
    confirmedDocuments: Array<{ document: string; version: string }>;
  }): Promise<CreateFormalizationOtpResult>;
  invalidateFormalizationOtp(otpId: string, reason?: string): Promise<void>;
  verifyAndFormalizeAgreementWithOtp(params: {
    userId: string;
    code: string;
    confirmedDocuments: Array<{ document: string; version: string }>;
    ipAddress: string;
    userAgent: string;
  }): Promise<VerifyFormalizationOtpResult>;
  getLatestFormalizationOtpByUser(userId: string): Promise<FormalizationOtpRequest | undefined>;
  countFormalizationOtpRequests(userId: string, since: Date): Promise<number>;
  isUserFormalized(userId: string, role?: string): Promise<{ isFormalized: boolean; formalizedAt?: Date; acceptedDocuments: string[] }>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User> = new Map();
  private clients: Map<string, Client> = new Map();
  private clientCreditHistories: Map<string, ClientCreditHistory> = new Map();
  private credits: Map<string, Credit> = new Map();
  private financialInstitutions: Map<string, FinancialInstitution> = new Map();
  // Bank analysis report storage
  private bankAnalysisReports: Map<string, BankAnalysisReport> = new Map();
  private commissions: Map<string, Commission> = new Map();
  private commissionAuditLogs: Map<string, CommissionAuditLog> = new Map();
  private notifications: Map<string, Notification> = new Map();
  private documents: Map<string, Document> = new Map();
  private tenants: Map<string, Tenant> = new Map();
  private tenantMembers: Map<string, TenantMember> = new Map();
  
  // Product system storage

  private productVariables: Map<string, ProductVariable> = new Map();
  private productTemplates: Map<string, ProductTemplate> = new Map();
  private institutionProducts: Map<string, InstitutionProduct> = new Map();
  private institutionProductVersions: Map<string, InstitutionProductVersion> = new Map();
  private legacyBackfilled: boolean = false;
  private products: Map<string, Product> = new Map();
  private productRequests: Map<string, ProductRequest> = new Map();
  
  // Financial institution requests storage
  private financialInstitutionRequests: Map<string, FinancialInstitutionRequest> = new Map();
  
  // Configuration system storage
  
  // Credit submission system storage
  private promoCodes: Map<string, PromoCode> = new Map();
  private promoRedemptions: Map<string, PromoRedemption> = new Map();
  private commercialAuditLogs: Map<string, any> = new Map();
  private userStatusRequests: Map<string, UserStatusRequest> = new Map();

  // Implement BankAnalysisReport methods
  async createBankAnalysisReport(report: InsertBankAnalysisReport): Promise<BankAnalysisReport> {
    const id = report.id ?? randomUUID();
    const newReport: BankAnalysisReport = {
      ...report,
      id,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as BankAnalysisReport;
    this.bankAnalysisReports.set(id, newReport);
    return newReport;
  }

  async getBankAnalysisReportById(id: string): Promise<BankAnalysisReport | undefined> {
    return this.bankAnalysisReports.get(id);
  }

  async getBankAnalysisReportsByClient(clientId: string): Promise<BankAnalysisReport[]> {
    return Array.from(this.bankAnalysisReports.values()).filter(r => r.clientId === clientId);
  }
  private creditSubmissionRequests: Map<string, CreditSubmissionRequest> = new Map();
  private creditSubmissionTargets: Map<string, CreditSubmissionTarget> = new Map();
  private legalDocumentVersions: Map<string, LegalDocumentVersionDb> = new Map();
  private legalAcceptances: Map<string, LegalAcceptance> = new Map();
  private formalizationOtpRequests: Map<string, FormalizationOtpRequest> = new Map();
  private personalizedSnapshots: Map<string, PersonalizedDocumentSnapshot> = new Map();
  private userLocks: Map<string, Promise<void>> = new Map();

  private async withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const currentLock = this.userLocks.get(userId) || Promise.resolve();
    let release: () => void = () => {};
    const nextLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.userLocks.set(userId, nextLock);
    try {
      await currentLock;
      return await fn();
    } finally {
      release();
      if (this.userLocks.get(userId) === nextLock) {
        this.userLocks.delete(userId);
      }
    }
  }

  constructor() {
    this.seedData();
    this.migrateExistingData();
    this.seedLegalDocumentVersions();
  }

  private seedLegalDocumentVersions(): void {
    for (const entry of catalog) {
      if (this.legalDocumentVersions.has(entry.id)) {
        continue;
      }
      this.legalDocumentVersions.set(entry.id, structuredClone({
        id: entry.id,
        document: entry.document,
        title: entry.title,
        version: entry.version,
        sourceFile: entry.sourceFile,
        content: entry.content,
        contentSha256: entry.contentSha256,
        effectiveAt: entry.effectiveAt ? new Date(entry.effectiveAt) : null,
        createdAt: new Date(),
      }));
    }
  }

  private createSeedFinancialInstitution(data: Partial<FinancialInstitution> & Pick<FinancialInstitution, "id" | "name">): FinancialInstitution {
    return {
      id: data.id,
      name: data.name,
      contactPerson: data.contactPerson ?? null,
      email: data.email ?? null,
      phone: data.phone ?? null,
      street: data.street ?? null,
      number: data.number ?? null,
      interior: data.interior ?? null,
      city: data.city ?? null,
      postalCode: data.postalCode ?? null,
      state: data.state ?? null,
      description: data.description ?? null,
      commissionRate: data.commissionRate ?? null,
      openingCommissionRate: data.openingCommissionRate ?? null,
      overrateCommissionRate: data.overrateCommissionRate ?? null,
      brokerCommissionRate: data.brokerCommissionRate ?? null,
      masterBrokerCommissionRate: data.masterBrokerCommissionRate ?? null,
      commissionRates: data.commissionRates ?? {},
      additionalCosts: data.additionalCosts ?? [],
      requirements: data.requirements ?? {},
      products: data.products ?? [],
      acceptedProfiles: data.acceptedProfiles ?? [],
      applicationProcess: data.applicationProcess ?? [],
      estimatedTimeframes: data.estimatedTimeframes ?? {},
      approvalTips: data.approvalTips ?? [],
      requiredDocuments: data.requiredDocuments ?? [],
      createdBy: data.createdBy ?? null,
      createdByAdmin: data.createdByAdmin ?? false,
      isActive: data.isActive ?? true,
      notes: data.notes ?? null,
      createdAt: data.createdAt ?? new Date(),
      updatedAt: data.updatedAt ?? new Date(),
    };
  }

  private createSeedUser(data: Partial<User> & Pick<User, "id" | "email" | "firstName" | "lastName" | "role">): User {
    return {
      id: data.id,
      email: data.email,
      password: data.password ?? null,
      authMethod: data.authMethod ?? "local",
      resetToken: data.resetToken ?? null,
      resetTokenExpiry: data.resetTokenExpiry ?? null,
      firstName: data.firstName,
      lastName: data.lastName,
      profileImageUrl: data.profileImageUrl ?? null,
      role: data.role,
      masterBrokerId: data.masterBrokerId ?? null,
      customLogo: data.customLogo ?? null,
      brandName: data.brandName ?? null,
      primaryColor: data.primaryColor ?? null,
      secondaryColor: data.secondaryColor ?? null,
      isWhiteLabel: data.isWhiteLabel ?? false,
      autoRegisterBrokers: data.autoRegisterBrokers ?? false,
      profileType: data.profileType ?? null,
      profileData: data.profileData ?? {},
      commercialReferences: data.commercialReferences ?? [],
      bankName: data.bankName ?? null,
      clabe: data.clabe ?? null,
      accountHolder: data.accountHolder ?? null,
      isActive: data.isActive ?? true,
      createdAt: data.createdAt ?? new Date(),
      updatedAt: data.updatedAt ?? new Date(),
    };
  }

  private createSeedClient(data: Partial<Client> & Pick<Client, "id" | "brokerId" | "type">): Client {
    return {
      id: data.id,
      brokerId: data.brokerId,
      type: data.type,
      businessName: data.businessName ?? null,
      firstName: data.firstName ?? null,
      lastName: data.lastName ?? null,
      rfc: data.rfc ?? null,
      curp: data.curp ?? null,
      email: data.email ?? null,
      phone: data.phone ?? null,
      address: data.address ?? null,
      street: data.street ?? null,
      number: data.number ?? null,
      interior: data.interior ?? null,
      postalCode: data.postalCode ?? null,
      state: data.state ?? null,
      industry: data.industry ?? null,
      yearsInBusiness: data.yearsInBusiness ?? null,
      legalRepresentative: data.legalRepresentative ?? null,
      guarantors: data.guarantors ?? [],
      guarantees: data.guarantees ?? [],
      profilingData: data.profilingData ?? {},
      ingresoMensualPromedio: data.ingresoMensualPromedio ?? null,
      edadCliente: data.edadCliente ?? null,
      estadoCivil: data.estadoCivil ?? null,
      nivelEducativo: data.nivelEducativo ?? null,
      nivelEducacionAccionista: data.nivelEducacionAccionista ?? null,
      experienciaCrediticia: data.experienciaCrediticia ?? null,
      objetivoCredito: data.objetivoCredito ?? null,
      plazoDeseado: data.plazoDeseado ?? null,
      capacidadPago: data.capacidadPago ?? null,
      ingresosFamiliares: data.ingresosFamiliares ?? null,
      dependientesEconomicos: data.dependientesEconomicos ?? null,
      tipoVivienda: data.tipoVivienda ?? null,
      antiguedadEmpleo: data.antiguedadEmpleo ?? null,
      sectoreEconomico: data.sectoreEconomico ?? null,
      tiempoActividad: data.tiempoActividad ?? null,
      clientesBanco: data.clientesBanco ?? null,
      productosFinancieros: data.productosFinancieros ?? null,
      montoSolicitado: data.montoSolicitado ?? null,
      garantias: data.garantias ?? null,
      historialPagos: data.historialPagos ?? null,
      referenciasComerciales: data.referenciasComerciales ?? null,
      egresoMensualPromedio: data.egresoMensualPromedio ?? null,
      ingresoAnual: data.ingresoAnual ?? null,
      participacionVentasGobierno: data.participacionVentasGobierno ?? null,
      ventasTerminalBancaria: data.ventasTerminalBancaria ?? null,
      buroAccionistaPrincipal: data.buroAccionistaPrincipal ?? null,
      buroEmpresa: data.buroEmpresa ?? null,
      atrasosDeudas: data.atrasosDeudas ?? null,
      atrasosDetalles: data.atrasosDetalles ?? null,
      garantia: data.garantia ?? null,
      garantiaDetalles: data.garantiaDetalles ?? {},
      avalObligadoSolidario: data.avalObligadoSolidario ?? null,
      satCiec: data.satCiec ?? null,
      estadosFinancieros: data.estadosFinancieros ?? null,
      opinionCumplimiento: data.opinionCumplimiento ?? null,
      opinionDetalles: data.opinionDetalles ?? null,
      creditosVigentes: data.creditosVigentes ?? null,
      creditosVigentesDetalles: data.creditosVigentesDetalles ?? [],
      puesto: data.puesto ?? null,
      antiguedadLaboral: data.antiguedadLaboral ?? null,
      ingresoMensualPromedioComprobables: data.ingresoMensualPromedioComprobables ?? null,
      ingresoMensualPromedioNoComprobables: data.ingresoMensualPromedioNoComprobables ?? null,
      gastosFijosMensualesPromedio: data.gastosFijosMensualesPromedio ?? null,
      buroPersonaFisica: data.buroPersonaFisica ?? null,
      atrasosDeudasBuro: data.atrasosDeudasBuro ?? null,
      atrasosDeudasBuroDetalles: data.atrasosDeudasBuroDetalles ?? null,
      cuentaConGarantiaFisica: data.cuentaConGarantiaFisica ?? null,
      garantiaFisicaDetalles: data.garantiaFisicaDetalles ?? {},
      tieneAvalObligadoSolidarioFisica: data.tieneAvalObligadoSolidarioFisica ?? null,
      observacionesAdicionalesFisica: data.observacionesAdicionalesFisica ?? null,
      nombreComercial: data.nombreComercial ?? null,
      ocupacion: data.ocupacion ?? null,
      direccionNegocioAplica: data.direccionNegocioAplica ?? null,
      esMismaDireccionNegocio: data.esMismaDireccionNegocio ?? null,
      calleNegocio: data.calleNegocio ?? null,
      numeroNegocio: data.numeroNegocio ?? null,
      interiorNegocio: data.interiorNegocio ?? null,
      codigoPostalNegocio: data.codigoPostalNegocio ?? null,
      estadoNegocio: data.estadoNegocio ?? null,
      ingresoMensualPromedioComprobablesSinSat: data.ingresoMensualPromedioComprobablesSinSat ?? null,
      ingresoMensualPromedioNoComprobablesSinSat: data.ingresoMensualPromedioNoComprobablesSinSat ?? null,
      gastosFijosMensualesPromedioSinSat: data.gastosFijosMensualesPromedioSinSat ?? null,
      buroPersonaFisicaSinSat: data.buroPersonaFisicaSinSat ?? null,
      atrasosDeudasBuroSinSat: data.atrasosDeudasBuroSinSat ?? null,
      atrasosDeudasBuroDetallesSinSat: data.atrasosDeudasBuroDetallesSinSat ?? null,
      cuentaConGarantiaSinSat: data.cuentaConGarantiaSinSat ?? null,
      garantiaSinSatDetalles: data.garantiaSinSatDetalles ?? {},
      tieneAvalObligadoSolidarioSinSat: data.tieneAvalObligadoSolidarioSinSat ?? null,
      observacionesAdicionalesSinSat: data.observacionesAdicionalesSinSat ?? null,
      notes: data.notes ?? null,
      isActive: data.isActive ?? true,
      createdAt: data.createdAt ?? new Date(),
      updatedAt: data.updatedAt ?? new Date(),
    };
  }

  private createSeedCredit(data: Partial<Credit> & Pick<Credit, "id" | "clientId" | "brokerId">): Credit {
    return {
      id: data.id,
      clientId: data.clientId,
      brokerId: data.brokerId,
      financialInstitutionId: data.financialInstitutionId ?? null,
      productTemplateId: data.productTemplateId ?? null,
      linkedSubmissionId: data.linkedSubmissionId ?? null,
      amount: data.amount ?? "0",
      interestRate: data.interestRate ?? null,
      term: data.term ?? null,
      frequency: data.frequency ?? null,
      purpose: data.purpose ?? null,
      status: data.status ?? "draft",
      startDate: data.startDate ?? null,
      endDate: data.endDate ?? null,
      paymentAmount: data.paymentAmount ?? null,
      remainingBalance: data.remainingBalance ?? null,
      paymentHistory: data.paymentHistory ?? [],
      amortizationTable: data.amortizationTable ?? [],
      documents: data.documents ?? [],
      notes: data.notes ?? null,
      finalProposal: data.finalProposal ?? {},
      createdAt: data.createdAt ?? new Date(),
      updatedAt: data.updatedAt ?? new Date(),
    };
  }

  private createSeedCommission(data: Partial<Commission> & Pick<Commission, "id" | "creditId" | "brokerId">): Commission {
    return {
      id: data.id,
      creditId: data.creditId,
      brokerId: data.brokerId,
      masterBrokerId: data.masterBrokerId ?? null,
      amount: data.amount ?? "0",
      status: data.status ?? "pending",
      commissionType: data.commissionType ?? null,
      brokerShare: data.brokerShare ?? null,
      masterBrokerShare: data.masterBrokerShare ?? null,
      appShare: data.appShare ?? null,
      paidAt: data.paidAt ?? null,
      createdAt: data.createdAt ?? new Date(),
    };
  }

  private createSeedProductVariable(data: Partial<ProductVariable> & Pick<ProductVariable, "id" | "name" | "displayName" | "dataType">): ProductVariable {
    return {
      id: data.id,
      name: data.name,
      displayName: data.displayName,
      description: data.description ?? null,
      dataType: data.dataType,
      options: data.options ?? {},
      defaultValue: data.defaultValue ?? null,
      minValue: data.minValue ?? null,
      maxValue: data.maxValue ?? null,
      unit: data.unit ?? null,
      category: data.category ?? null,
      isRequired: data.isRequired ?? null,
      isActive: data.isActive ?? true,
      createdBy: data.createdBy ?? null,
      createdAt: data.createdAt ?? new Date(),
      updatedAt: data.updatedAt ?? new Date(),
    };
  }

  private seedData() {
    // Seed financial institutions
    const institution1 = this.createSeedFinancialInstitution({
      id: "fin-1",
      name: "Banco Comercial Mexicano",
      contactPerson: "María González",
      email: "maria.gonzalez@bcm.mx",
      phone: "+52 55 1234 5678",
      openingCommissionRate: "2.5",
      overrateCommissionRate: "1.0",
      masterBrokerCommissionRate: "40.0",
      brokerCommissionRate: "60.0",
      additionalCosts: [],
      requirements: {},
      products: [],
      createdByAdmin: true,
    });
    this.financialInstitutions.set(institution1.id, institution1);

    // Add Pretmex
    const pretmex = this.createSeedFinancialInstitution({
      id: "fin-pretmex",
      name: "Pretmex",
      contactPerson: "Carlos Ruiz",
      email: "carlos.ruiz@pretmex.mx",
      phone: "+52 55 9876 5432",
      openingCommissionRate: "3.0",
      overrateCommissionRate: "1.5",
      masterBrokerCommissionRate: "45.0",
      brokerCommissionRate: "55.0",
      additionalCosts: [],
      requirements: {},
      products: [],
      createdByAdmin: true,
    });
    this.financialInstitutions.set(pretmex.id, pretmex);

    // Add Konfio
    const konfio = this.createSeedFinancialInstitution({
      id: "fin-konfio",
      name: "Konfio",
      contactPerson: "Ana Mendoza",
      email: "ana.mendoza@konfio.mx",
      phone: "+52 55 5555 1234",
      openingCommissionRate: "2.8",
      overrateCommissionRate: "1.2",
      masterBrokerCommissionRate: "35.0",
      brokerCommissionRate: "65.0",
      additionalCosts: [],
      requirements: {},
      products: [],
      createdByAdmin: true,
    });
    this.financialInstitutions.set(konfio.id, konfio);

    // Create sub-brokers (will be assigned to master broker when user logs in)
    const broker1 = this.createSeedUser({
      id: "broker-1",
      email: "broker1@brokerapp.mx",
      firstName: "Luis",
      lastName: "Hernández",
      role: "broker",
      masterBrokerId: "43418506",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.users.set(broker1.id, broker1);

    const broker2 = this.createSeedUser({
      id: "broker-2",
      email: "broker2@brokerapp.mx",
      firstName: "Carmen",
      lastName: "López",
      role: "broker",
      masterBrokerId: "43418506",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.users.set(broker2.id, broker2);

    const broker3 = this.createSeedUser({
      id: "broker-3",
      email: "broker3@brokerapp.mx",
      firstName: "Roberto",
      lastName: "Martínez",
      role: "broker",
      masterBrokerId: "43418506",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.users.set(broker3.id, broker3);

    // Create specific user Luis Llano
    const luisLlano = this.createSeedUser({
      id: "user-luis-llano",
      email: "luis.llano@brokerapp.mx",
      firstName: "Luis",
      lastName: "Llano",
      role: "master_broker",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.users.set(luisLlano.id, luisLlano);

    // Create super admin user for platform management
    const superAdmin = this.createSeedUser({
      id: "user-super-admin",
      email: "admin@brokerapp.mx",
      firstName: "Platform",
      lastName: "Administrator",
      role: "super_admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.users.set(superAdmin.id, superAdmin);

    // Add specific super admin user for this session
    const sessionAdmin = this.createSeedUser({
      id: "user-session-admin",
      email: "francocb79@gmail.com",
      firstName: "Franco",
      lastName: "Calderón",
      role: "super_admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.users.set(sessionAdmin.id, sessionAdmin);

    // Seed test tenants
    const platformTenant: Tenant = {
      id: "tenant-platform",
      type: "platform",
      name: "Broker Platform",
      slug: "platform",
      parentTenantId: null,
      settings: { theme: "default", features: ["all"] },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenants.set(platformTenant.id, platformTenant);

    const masterBrokerTenant: Tenant = {
      id: "tenant-mb-1",
      type: "master_broker",
      name: "Master Broker Organization",
      slug: "master-broker-org",
      parentTenantId: "tenant-platform",
      settings: { branding: "custom", colors: { primary: "#3b82f6" } },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenants.set(masterBrokerTenant.id, masterBrokerTenant);

    // Create tenant memberships
    const platformMembership: TenantMember = {
      id: "tm-platform-1",
      tenantId: "tenant-platform",
      userId: "user-luis-llano",
      role: "owner",
      isActive: true,
      joinedAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenantMembers.set(platformMembership.id, platformMembership);

    // Super admin platform membership
    const superAdminPlatformMembership: TenantMember = {
      id: "tm-platform-super",
      tenantId: "tenant-platform",
      userId: "user-super-admin",
      role: "owner",
      isActive: true,
      joinedAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenantMembers.set(superAdminPlatformMembership.id, superAdminPlatformMembership);

    const mbMembership: TenantMember = {
      id: "tm-mb-1",
      tenantId: "tenant-mb-1",
      userId: "user-luis-llano",
      role: "owner",
      isActive: true,
      joinedAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenantMembers.set(mbMembership.id, mbMembership);

    // Create client OXF SA de CV
    const oxfClient = this.createSeedClient({
      id: "client-oxf",
      brokerId: "43418506",
      type: "moral",
      businessName: "OXF SA de CV",
      rfc: "OXF940101ABC",
      email: "contacto@oxf.mx",
      phone: "+52 55 1234 9876",
      street: "Av. Reforma",
      number: "123",
      postalCode: "06600",
      state: "CDMX",
      industry: "Tecnología",
      yearsInBusiness: 5,
      legalRepresentative: {
        name: "Francisco Jiménez",
        position: "Director General",
        rfc: "JIFR850315XYZ"
      },
      notes: "Cliente corporativo importante",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.clients.set(oxfClient.id, oxfClient);

    // Create clients for sub-brokers
    const client1 = this.createSeedClient({
      id: "client-1",
      brokerId: "broker-1",
      type: "physical",
      firstName: "María",
      lastName: "Sánchez",
      rfc: "SAMA850315ABC",
      curp: "SAMA850315MDFNRR07",
      email: "maria.sanchez@email.com",
      phone: "+52 55 1111 2222",
      street: "Calle Norte",
      number: "45",
      postalCode: "01000",
      state: "CDMX",
      industry: "Comercio",
      yearsInBusiness: 3,
      notes: "Cliente persona física",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.clients.set(client1.id, client1);

    const client2 = this.createSeedClient({
      id: "client-2",
      brokerId: "broker-2",
      type: "moral",
      businessName: "Innovación Empresarial SA",
      rfc: "IEM920101XYZ",
      email: "info@innovacion.mx",
      phone: "+52 55 3333 4444",
      street: "Insurgentes Sur",
      number: "200",
      postalCode: "03100",
      state: "CDMX",
      industry: "Servicios",
      yearsInBusiness: 8,
      legalRepresentative: {
        name: "Pedro Ramírez",
        position: "CEO",
        rfc: "RAMP750420DEF"
      },
      notes: "Empresa de servicios tecnológicos",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.clients.set(client2.id, client2);

    const client3 = this.createSeedClient({
      id: "client-3",
      brokerId: "broker-3",
      type: "physical",
      firstName: "Jorge",
      lastName: "García",
      rfc: "GAJO780912GHI",
      curp: "GAJO780912HDFRCR05",
      email: "jorge.garcia@email.com",
      phone: "+52 55 5555 6666",
      street: "Polanco",
      number: "78",
      postalCode: "11550",
      state: "CDMX",
      industry: "Construcción",
      yearsInBusiness: 12,
      notes: "Contratista independiente",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.clients.set(client3.id, client3);

    // Create credit for OXF SA de CV (5 million with 2.5% commission)
    const oxfCredit = this.createSeedCredit({
      id: "credit-oxf",
      clientId: "client-oxf",
      brokerId: "43418506",
      financialInstitutionId: "fin-1",
      amount: "5000000.00",
      term: 36,
      interestRate: "12.5",
      frequency: "monthly",
      status: "approved",
      startDate: "2024-01-01",
      endDate: "2027-01-01",
      paymentAmount: "138889.00",
      remainingBalance: "5000000.00",
      notes: "Crédito aprobado para expansión de operaciones",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.credits.set(oxfCredit.id, oxfCredit);

    // Create credits for sub-brokers with different statuses
    const credit1 = this.createSeedCredit({
      id: "credit-1",
      clientId: "client-1",
      brokerId: "broker-1",
      financialInstitutionId: "fin-pretmex",
      amount: "800000.00",
      term: 24,
      interestRate: "15.0",
      frequency: "monthly",
      status: "en_revision",
      notes: "En proceso de evaluación",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.credits.set(credit1.id, credit1);

    const credit2 = this.createSeedCredit({
      id: "credit-2",
      clientId: "client-2",
      brokerId: "broker-2",
      financialInstitutionId: "fin-konfio",
      amount: "1500000.00",
      term: 48,
      interestRate: "11.8",
      frequency: "monthly",
      status: "validacion_juridica",
      notes: "Documentos en validación jurídica",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.credits.set(credit2.id, credit2);

    const credit3 = this.createSeedCredit({
      id: "credit-3",
      clientId: "client-3",
      brokerId: "broker-3",
      financialInstitutionId: "fin-1",
      amount: "600000.00",
      term: 18,
      interestRate: "18.5",
      frequency: "monthly",
      status: "rechazado",
      notes: "Rechazado por falta de garantías suficientes",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.credits.set(credit3.id, credit3);

    // Create commission for OXF credit
    const oxfCommission = this.createSeedCommission({
      id: "comm-oxf",
      creditId: "credit-oxf",
      brokerId: "43418506",
      amount: "125000.00",
      status: "pendiente",
      brokerShare: "125000.00",
      createdAt: new Date(),
    });
    this.commissions.set(oxfCommission.id, oxfCommission);

    // Seed product variables - predefined variables for the system
    const tipoCredito = this.createSeedProductVariable({
      id: "var-tipo-credito",
      name: "tipo_credito",
      displayName: "Tipo de Crédito",
      dataType: "select",
      options: {
        options: [
          { value: "simple", label: "Crédito Simple" },
          { value: "revolvente", label: "Crédito Revolvente" },
          { value: "hipotecario", label: "Crédito Hipotecario" },
          { value: "automotriz", label: "Crédito Automotriz" },
          { value: "pyme", label: "Crédito PYME" }
        ]
      },
      category: "basic",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.productVariables.set(tipoCredito.id, tipoCredito);

    const destino = this.createSeedProductVariable({
      id: "var-destino",
      name: "destino",
      displayName: "Destino",
      dataType: "select",
      options: {
        options: [
          { value: "capital_trabajo", label: "Capital de Trabajo" },
          { value: "expansion", label: "Expansión del Negocio" },
          { value: "equipamiento", label: "Compra de Equipamiento" },
          { value: "refinanciamiento", label: "Refinanciamiento" },
          { value: "inventario", label: "Financiamiento de Inventario" },
          { value: "personal", label: "Gastos Personales" }
        ]
      },
      category: "basic",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.productVariables.set(destino.id, destino);

    const monto: ProductVariable = {
      id: "var-monto",
      name: "monto",
      displayName: "Monto",
      description: "Rango de monto del crédito (Mínimo y Máximo)",
      variableType: "range",
      configuration: {
        min: 50000,
        max: 50000000,
        step: 10000,
        currency: "MXN",
        format: "currency"
      },
      category: "financial",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productVariables.set(monto.id, monto);

    const plazos: ProductVariable = {
      id: "var-plazos",
      name: "plazos",
      displayName: "Plazos",
      description: "Plazos disponibles para el crédito en meses",
      variableType: "select",
      configuration: {
        options: [
          { value: "6", label: "6 meses" },
          { value: "12", label: "12 meses" },
          { value: "18", label: "18 meses" },
          { value: "24", label: "24 meses" },
          { value: "36", label: "36 meses" },
          { value: "48", label: "48 meses" },
          { value: "60", label: "60 meses" }
        ],
        multiple: true
      },
      category: "financial",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productVariables.set(plazos.id, plazos);

    const comisionApertura: ProductVariable = {
      id: "var-comision-apertura",
      name: "comision_apertura",
      displayName: "Comisión por Apertura",
      description: "Porcentaje de comisión por apertura del crédito",
      variableType: "range",
      configuration: {
        min: 0,
        max: 10,
        step: 0.1,
        suffix: "%",
        format: "percentage"
      },
      category: "financial",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productVariables.set(comisionApertura.id, comisionApertura);

    const tasaInteres: ProductVariable = {
      id: "var-tasa-interes",
      name: "tasa_interes",
      displayName: "Tasa de Interés",
      description: "Rango de tasa de interés (Mínima y Máxima)",
      variableType: "range",
      configuration: {
        min: 8.0,
        max: 35.0,
        step: 0.1,
        suffix: "% anual",
        format: "percentage"
      },
      category: "financial",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productVariables.set(tasaInteres.id, tasaInteres);

    const garantias: ProductVariable = {
      id: "var-garantias",
      name: "garantias",
      displayName: "Garantías",
      description: "Tipos de garantías requeridas",
      variableType: "select",
      configuration: {
        options: [
          { value: "sin_garantia", label: "Sin Garantía" },
          { value: "garantia_liquida", label: "Garantía Líquida" },
          { value: "aval", label: "Aval" },
          { value: "hipotecaria", label: "Garantía Hipotecaria" },
          { value: "prendaria", label: "Garantía Prendaria" },
          { value: "fiduciaria", label: "Garantía Fiduciaria" }
        ],
        multiple: true
      },
      category: "requirements",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productVariables.set(garantias.id, garantias);

    const avales: ProductVariable = {
      id: "var-avales",
      name: "avales",
      displayName: "Avales",
      description: "Requisitos de avales para el crédito",
      variableType: "select",
      configuration: {
        options: [
          { value: "no_requerido", label: "No Requerido" },
          { value: "un_aval", label: "Un Aval" },
          { value: "dos_avales", label: "Dos Avales" },
          { value: "aval_solidario", label: "Aval Solidario" },
          { value: "aval_mancomunado", label: "Aval Mancomunado" }
        ]
      },
      category: "requirements",
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productVariables.set(avales.id, avales);

    // Seed Products (simplified structure)
    const bcmCreditoSimple: Product = {
      id: "product-bcm-simple",
      institutionId: "fin-1", // Banco Comercial Mexicano
      name: "BCM Crédito Simple",
      description: "Producto básico de crédito simple para empresas de BCM",
      category: "business",
      availableVariables: {
        "var-tipo-credito": { required: true, defaultValue: "simple" },
        "var-destino": { required: true },
        "var-monto": { required: true, minValue: 50000, maxValue: 3000000 },
        "var-plazos": { required: true, allowedValues: ["12", "24", "36"] },
        "var-tasa-interes": { required: true, minValue: 14.5, maxValue: 25 },
        "var-comision-apertura": { required: true, defaultValue: 2.0 },
        "var-garantias": { required: true },
        "var-avales": { required: false, defaultValue: "no_requerido" }
      },
      configuration: {
        tasa_preferencial: 14.5,
        monto_maximo: 3000000,
        comision_especial: 2.0,
        score_minimo: 650,
        antiguedad_minima_meses: 6
      },
      requirements: {
        score_minimo: 650,
        antiguedad_minima_meses: 6
      },
      documents: ["rfc", "estados_financieros", "comprobante_ingresos", "referencias_comerciales"],
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.products.set(bcmCreditoSimple.id, bcmCreditoSimple);

    const pretmexPyme: Product = {
      id: "product-pretmex-pyme",
      institutionId: "fin-pretmex", // Pretmex
      name: "Pretmex PYME Plus",
      description: "Producto especializado para pequeñas y medianas empresas de Pretmex",
      category: "business",
      availableVariables: {
        "var-tipo-credito": { required: true, defaultValue: "pyme" },
        "var-destino": { required: true, allowedValues: ["capital_trabajo", "expansion", "equipamiento"] },
        "var-monto": { required: true, minValue: 100000, maxValue: 8000000 },
        "var-plazos": { required: true, allowedValues: ["12", "18", "24", "36", "48"] },
        "var-tasa-interes": { required: true, minValue: 17.5, maxValue: 30 },
        "var-comision-apertura": { required: true, defaultValue: 3.5 },
        "var-garantias": { required: true },
        "var-avales": { required: true, defaultValue: "un_aval" }
      },
      configuration: {
        tasa_preferencial: 17.5,
        monto_maximo: 8000000,
        comision_especial: 3.5,
        score_minimo: 700,
        antiguedad_minima_meses: 12
      },
      requirements: {
        score_minimo: 700,
        antiguedad_minima_meses: 12
      },
      documents: ["rfc", "estados_financieros", "flujo_efectivo", "comprobante_ingresos", "plan_negocio", "proyecciones_financieras"],
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.products.set(pretmexPyme.id, pretmexPyme);

    const konfioPyme: Product = {
      id: "product-konfio-pyme",
      institutionId: "fin-konfio", // Konfio
      name: "Konfio Capital Empresarial",
      description: "Solución de capital empresarial flexible de Konfio",
      category: "business",
      availableVariables: {
        "var-tipo-credito": { required: true, defaultValue: "pyme" },
        "var-destino": { required: true, allowedValues: ["capital_trabajo", "expansion", "equipamiento"] },
        "var-monto": { required: true, minValue: 100000, maxValue: 5000000 },
        "var-plazos": { required: true, allowedValues: ["12", "18", "24", "36", "48"] },
        "var-tasa-interes": { required: true, minValue: 19.0, maxValue: 30 },
        "var-comision-apertura": { required: true, defaultValue: 2.8 },
        "var-garantias": { required: true },
        "var-avales": { required: true, defaultValue: "un_aval" }
      },
      configuration: {
        tasa_preferencial: 19.0,
        monto_maximo: 5000000,
        comision_especial: 2.8,
        score_minimo: 700,
        antiguedad_minima_meses: 12
      },
      requirements: {
        score_minimo: 700,
        antiguedad_minima_meses: 12
      },
      documents: ["rfc", "estados_financieros", "comprobante_ingresos", "buro_comercial"],
      isActive: true,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.products.set(konfioPyme.id, konfioPyme);

    const legacyInactiveProd: Product = {
      id: "product-legacy-inactive",
      institutionId: "fin-1",
      name: "BCM Crédito Tradicional (Legacy Inactivo)",
      description: "Producto legacy inactivo descontinuado de BCM",
      category: "business",
      availableVariables: {},
      configuration: { minAmount: 50000, maxAmount: 1000000 },
      requirements: {},
      documents: ["rfc"],
      isActive: false,
      createdBy: "user-super-admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.products.set(legacyInactiveProd.id, legacyInactiveProd);

    // Seed sample product requests
    const sampleRequest: ProductRequest = {
      id: "request-sample-1",
      requestedBy: "user-luis-llano",
      institutionName: null,
      existingInstitutionId: "fin-1",
      productName: "BCM Crédito Automotriz",
      productDescription: "Producto de crédito especializado para compra de vehículos",
      businessJustification: "Varios clientes están solicitando financiamiento automotriz y BCM no tiene este producto disponible",
      estimatedVolume: "10-15 créditos mensuales",
      targetMarket: "Personas físicas con ingresos comprobables",
      desiredConfiguration: {
        monto_minimo: 50000,
        monto_maximo: 2000000,
        plazos: ["12", "24", "36", "48", "60"],
        tasa_base: 16.5,
        enganche_minimo: 15
      },
      status: "pending",
      reviewedBy: null,
      reviewNotes: null,
      reviewedAt: null,
      createdProductId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productRequests.set(sampleRequest.id, sampleRequest);
  }

  // User operations
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(user => user.email === email);
  }

  async getAllUsers(): Promise<User[]> {
    return Array.from(this.users.values()).sort((a, b) => {
      const aName = `${a.firstName || ''} ${a.lastName || ''}`.trim();
      const bName = `${b.firstName || ''} ${b.lastName || ''}`.trim();
      return aName.localeCompare(bName);
    });
  }

  async createUser(userData: UpsertUser): Promise<User> {
    return this.upsertUser(userData);
  }

  async createLocalUser(userData: { email: string; password: string; firstName: string; lastName: string; authMethod: string; role: string; masterBrokerId?: string; referralCode?: string }): Promise<User> {
    const id = randomUUID();
    const user: User = {
      id,
      email: userData.email,
      password: userData.password,
      authMethod: userData.authMethod,
      firstName: userData.firstName,
      lastName: userData.lastName,
      role: userData.role,
      accessStatus: "free",
      profileImageUrl: null,
      masterBrokerId: userData.masterBrokerId || null,
      referralCode: userData.referralCode || null,
      customLogo: null,
      brandName: null,
      primaryColor: null,
      secondaryColor: null,
      isWhiteLabel: false,
      autoRegisterBrokers: false,
      profileType: null,
      profileData: {},
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(id, user);
    return user;
  }

  async getUsersByMasterBroker(masterBrokerId: string): Promise<User[]> {
    return Array.from(this.users.values()).filter(user => user.masterBrokerId === masterBrokerId);
  }

  async setPasswordResetToken(userId: string, token: string, expiry: Date): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    this.users.set(userId, { ...user, resetToken: token, resetTokenExpiry: expiry, updatedAt: new Date() } as User);
  }

  async getUserByResetToken(token: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(user => user.resetToken === token);
  }

  async clearPasswordResetToken(userId: string): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    this.users.set(userId, { ...user, resetToken: null, resetTokenExpiry: null, updatedAt: new Date() } as User);
  }

  async updateUserPassword(userId: string, hashedPassword: string): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    this.users.set(userId, { ...user, password: hashedPassword, authMethod: user.authMethod || 'local', updatedAt: new Date() } as User);
  }


  async completeInvitationActivation(params: InvitationActivationInput): Promise<LegalAcceptance[]> {
    return this.withUserLock(params.userId, async () => {
      const user = this.users.get(params.userId);
      if (!user || user.resetToken !== params.token || user.password ||
          !user.resetTokenExpiry || new Date(user.resetTokenExpiry).getTime() <= Date.now()) {
        throw new Error("Token de activación inválido, consumido o expirado.");
      }
      for (const candidate of [params.termsDoc, params.privacyDoc]) {
        const official = getApprovedLegalDocument(candidate.document, candidate.version);
        const persisted = this.legalDocumentVersions.get(candidate.id);
        if (!official || !persisted || official.id !== candidate.id ||
            official.contentSha256 !== candidate.contentSha256 ||
            persisted.contentSha256 !== candidate.contentSha256 ||
            createHash("sha256").update(persisted.content, "utf8").digest("hex") !== candidate.contentSha256) {
          throw new Error("Documento legal de activación no vigente o no verificable.");
        }
      }
      const prior = Array.from(this.legalAcceptances.values()).filter(a =>
        a.userId === user.id && (a.document === "terminos" || a.document === "aviso")
      );
      if (prior.length) throw new Error("La activación legal ya fue registrada. Contacta soporte.");
      const now = new Date();
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || null;
      const makeEvidence = (doc: InvitationActivationInput["termsDoc"], acceptanceType: string): LegalAcceptance => ({
        id: randomUUID(), userId: user.id, userEmail: user.email!,
        userName: fullName, documentId: doc.id, document: doc.document,
        version: doc.version, contentSha256: doc.contentSha256,
        acceptanceType, ipAddress: params.ipAddress, userAgent: params.userAgent,
        acceptedAt: now,
      });
      const terms = makeEvidence(params.termsDoc, "accept_terms");
      const privacy = makeEvidence(params.privacyDoc, "acknowledge_privacy");
      // Match PostgreSQL behavior in the deterministic in-memory adapter.
      const invitedCode = (user.profileData as any)?.invitationPromoCode;
      const promo = typeof invitedCode === "string" && invitedCode.trim() ?
        Array.from(this.promoCodes.values()).find(p => p.code === invitedCode.trim().toUpperCase()) : null;
      if (invitedCode && (!promo || !promo.isActive || promo.benefitType !== "free_months" ||
          promo.durationMonths !== 12 || new Date(promo.startsAt) > now ||
          (promo.expiresAt && new Date(promo.expiresAt) <= now) ||
          (promo.maxUses != null && (promo.currentUses || 0) >= promo.maxUses) ||
          !["global", "alliance", "campaign", user.role].includes(promo.targetScope))) {
        throw new Error("La cortesía de la invitación ya no está disponible; solicita un nuevo código.");
      }
      const endsAt = promo ? annualCourtesyExpiry(now) : null;
      // All validations happen before any of the memory writes.
      this.legalAcceptances.set(terms.id, structuredClone(terms));
      this.legalAcceptances.set(privacy.id, structuredClone(privacy));
      if (promo && endsAt) {
        const redemptionId = randomUUID();
        this.promoRedemptions.set(redemptionId, {
          id: redemptionId, promoCodeId: promo.id, userId: user.id, tenantId: null,
          appliedAt: now, startsAt: now, expiresAt: endsAt, status: "active",
          metadata: { source: "broker_invitation_activation", code: promo.code, durationMonths: 12 },
          createdAt: now,
        } as any);
        this.promoCodes.set(promo.id, { ...promo, currentUses: (promo.currentUses || 0) + 1 });
      }
      this.users.set(user.id, { ...user, password: params.passwordHash,
        resetToken: null, resetTokenExpiry: null, updatedAt: now,
        ...(promo && endsAt ? {
          accessStatus: "promotional", accessStatusExpiresAt: endsAt,
          accessStatusNotes: `12 meses sin costo por invitación: ${promo.code}`, activePromoId: promo.id,
        } : {}),
      });
      return [structuredClone(terms), structuredClone(privacy)];
    });
  }

  async getLegalDocumentVersions(): Promise<LegalDocumentVersionDb[]> {
    return Array.from(this.legalDocumentVersions.values()).map((v) => structuredClone(v));
  }

  async getLegalDocumentVersion(id: string): Promise<LegalDocumentVersionDb | undefined> {
    const doc = this.legalDocumentVersions.get(id);
    return doc ? structuredClone(doc) : undefined;
  }

  async createLegalDocumentVersion(data: InsertLegalDocumentVersionDb): Promise<LegalDocumentVersionDb> {
    const id = data.id || `${data.document}:${data.version}`;
    const doc: LegalDocumentVersionDb = {
      id,
      document: data.document,
      title: data.title,
      version: data.version,
      sourceFile: data.sourceFile || "commercial_config",
      content: data.content,
      contentSha256: data.contentSha256,
      effectiveAt: data.effectiveAt ? new Date(data.effectiveAt) : new Date(),
      createdAt: new Date(),
    };
    this.legalDocumentVersions.set(doc.id, structuredClone(doc));
    return structuredClone(doc);
  }

  async getLegalAcceptancesForUsers(userIds: string[]): Promise<Pick<LegalAcceptance, "userId" | "document" | "version" | "acceptedAt">[]> {
    const allowed = new Set(userIds);
    if (!allowed.size) return [];
    return Array.from(this.legalAcceptances.values())
      .filter(a => allowed.has(a.userId))
      .map(a => ({ userId: a.userId, document: a.document, version: a.version, acceptedAt: a.acceptedAt }));
  }

  async getLegalAcceptancesByUser(userId: string): Promise<LegalAcceptance[]> {
    return Array.from(this.legalAcceptances.values())
      .filter((a) => a.userId === userId)
      .sort((a, b) => new Date(b.acceptedAt).getTime() - new Date(a.acceptedAt).getTime())
      .map((a) => structuredClone(a));
  }

  async createLegalAcceptance(data: InsertLegalAcceptance): Promise<LegalAcceptance> {
    const id = (data as any).id || randomUUID();
    const acceptance: LegalAcceptance = {
      id,
      userId: data.userId,
      userEmail: data.userEmail,
      userName: data.userName ?? null,
      documentId: data.documentId,
      document: data.document,
      version: data.version,
      contentSha256: data.contentSha256,
      acceptanceType: data.acceptanceType,
      ipAddress: data.ipAddress ?? null,
      userAgent: data.userAgent,
      acceptedAt: (data as any).acceptedAt ? new Date((data as any).acceptedAt) : new Date(),
      templateSha256: data.templateSha256 ?? null,
      personalizedSha256: data.personalizedSha256 ?? null,
      personalizedSnapshot: data.personalizedSnapshot ?? null,
    };
    if (this.legalAcceptances.has(acceptance.id)) {
      throw Object.assign(new Error("Duplicate legal acceptance primary key"), { code: "23505" });
    }
    this.legalAcceptances.set(acceptance.id, structuredClone(acceptance));
    return structuredClone(acceptance);
  }

  async getLegalAcceptanceById(id: string): Promise<LegalAcceptance | undefined> {
    const acc = this.legalAcceptances.get(id);
    return acc ? structuredClone(acc) : undefined;
  }

  async getPersonalizedAgreementSnapshot(acceptanceId: string): Promise<PersonalizedDocumentSnapshot | undefined> {
    const snap = this.personalizedSnapshots.get(acceptanceId);
    return snap ? structuredClone(snap) : undefined;
  }

  async registerUserWithLegalEvidence(params: {
    userData: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      authMethod: string;
      role: string;
      masterBrokerId?: string;
      referralCode?: string;
    };
    evidence: {
      ipAddress: string | null;
      userAgent: string;
      termsDoc: {
        id: string;
        document: string;
        version: string;
        contentSha256: string;
      };
      privacyDoc: {
        id: string;
        document: string;
        version: string;
        contentSha256: string;
      };
    };
  }): Promise<{ user: User; acceptances: LegalAcceptance[]; tenant: Tenant; member: TenantMember }> {
    // 1. Validate against approved catalog
    const catalogTerms = getApprovedLegalDocument(params.evidence.termsDoc.document, params.evidence.termsDoc.version);
    if (!catalogTerms) {
      throw new Error(`La versión de Términos (${params.evidence.termsDoc.version}) no está aprobada en el catálogo.`);
    }
    if (catalogTerms.contentSha256 !== params.evidence.termsDoc.contentSha256) {
      throw new Error("Discrepancia en el hash de los Términos y Condiciones.");
    }

    const catalogPrivacy = getApprovedLegalDocument(params.evidence.privacyDoc.document, params.evidence.privacyDoc.version);
    if (!catalogPrivacy) {
      throw new Error(`La versión del Aviso de Privacidad (${params.evidence.privacyDoc.version}) no está aprobada en el catálogo.`);
    }
    if (catalogPrivacy.contentSha256 !== params.evidence.privacyDoc.contentSha256) {
      throw new Error("Discrepancia en el hash del Aviso de Privacidad.");
    }

    // 2. Verify persisted versions match catalog and hashes
    const persistedTerms = this.legalDocumentVersions.get(params.evidence.termsDoc.id);
    if (!persistedTerms) {
      throw new Error(`La versión de Términos (${params.evidence.termsDoc.id}) no se encuentra persistida.`);
    }
    if (
      persistedTerms.contentSha256 !== catalogTerms.contentSha256 ||
      persistedTerms.document !== catalogTerms.document ||
      persistedTerms.version !== catalogTerms.version
    ) {
      throw new Error("Discrepancia detectada entre Términos persistidos y catálogo aprobado.");
    }
    const termsHash = createHash("sha256").update(persistedTerms.content, "utf8").digest("hex");
    if (termsHash !== catalogTerms.contentSha256) {
      throw new Error("Discrepancia en la integridad del contenido persistido de Términos.");
    }

    const persistedPrivacy = this.legalDocumentVersions.get(params.evidence.privacyDoc.id);
    if (!persistedPrivacy) {
      throw new Error(`La versión del Aviso (${params.evidence.privacyDoc.id}) no se encuentra persistida.`);
    }
    if (
      persistedPrivacy.contentSha256 !== catalogPrivacy.contentSha256 ||
      persistedPrivacy.document !== catalogPrivacy.document ||
      persistedPrivacy.version !== catalogPrivacy.version
    ) {
      throw new Error("Discrepancia detectada entre Aviso persistido y catálogo aprobado.");
    }
    const privacyHash = createHash("sha256").update(persistedPrivacy.content, "utf8").digest("hex");
    if (privacyHash !== catalogPrivacy.contentSha256) {
      throw new Error("Discrepancia en la integridad del contenido persistido de Aviso.");
    }

    // 3. Check duplicate email
    const existing = await this.getUserByEmail(params.userData.email);
    if (existing) {
      throw new Error("Este email ya está registrado");
    }

    const id = randomUUID();
    const now = new Date();
    const user: User = {
      id,
      email: params.userData.email,
      password: params.userData.password,
      authMethod: params.userData.authMethod || "local",
      firstName: params.userData.firstName,
      lastName: params.userData.lastName,
      role: params.userData.role || "broker",
      profileImageUrl: null,
      masterBrokerId: params.userData.masterBrokerId || null,
      referralCode: params.userData.referralCode || null,
      customLogo: null,
      brandName: null,
      primaryColor: null,
      secondaryColor: null,
      isWhiteLabel: false,
      autoRegisterBrokers: false,
      profileType: null,
      profileData: {},
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    const termsAcceptance: LegalAcceptance = {
      id: randomUUID(),
      userId: user.id,
      userEmail: user.email!,
      documentId: params.evidence.termsDoc.id,
      document: params.evidence.termsDoc.document,
      version: params.evidence.termsDoc.version,
      contentSha256: params.evidence.termsDoc.contentSha256,
      acceptanceType: "accept_terms",
      ipAddress: params.evidence.ipAddress ?? null,
      userAgent: params.evidence.userAgent,
      acceptedAt: now,
    };

    const privacyAcceptance: LegalAcceptance = {
      id: randomUUID(),
      userId: user.id,
      userEmail: user.email!,
      documentId: params.evidence.privacyDoc.id,
      document: params.evidence.privacyDoc.document,
      version: params.evidence.privacyDoc.version,
      contentSha256: params.evidence.privacyDoc.contentSha256,
      acceptanceType: "acknowledge_privacy",
      ipAddress: params.evidence.ipAddress ?? null,
      userAgent: params.evidence.userAgent,
      acceptedAt: now,
    };

    // Recovered atomic Broker tenant and owner membership from the approved
    // network-formalization branch. Resolve topology BEFORE any write.
    let parentTenantId: string;
    if (params.userData.masterBrokerId) {
      const master = this.users.get(params.userData.masterBrokerId);
      const status = master?.status || (master?.isActive ? "active" : "inactive");
      if (!master || master.role !== "master_broker" || master.isActive === false || status !== "active") {
        throw new Error("El Master Broker de afiliación no es válido o no está activo.");
      }
      const owned = Array.from(this.tenants.values()).filter((t) =>
        t.type === "master_broker" &&
        ((t.settings as any)?.legacyOwnerUserId === master.id ||
          Array.from(this.tenantMembers.values()).some((m) =>
            m.tenantId === t.id && m.userId === master.id && m.role === "owner" && m.isActive !== false
          ))
      );
      if (owned.length !== 1) {
        throw new Error("No se encontró de forma unívoca la organización del Master Broker.");
      }
      parentTenantId = owned[0].id;
    } else {
      const platform = Array.from(this.tenants.values()).filter((t) => t.type === "platform" || t.slug === "platform");
      if (platform.length !== 1) {
        throw new Error("No se encontró de forma unívoca la organización de plataforma requerida para el registro directo.");
      }
      parentTenantId = platform[0].id;
    }

    const tenant: Tenant = {
      id: randomUUID(),
      name: (`Broker ${user.firstName || ""} ${user.lastName || ""}`).trim(),
      slug: `broker-${id.slice(0, 8).toLowerCase()}`,
      type: "broker", parentTenantId,
      settings: { legacyOwnerUserId: id, createdFrom: "canonical_broker_creation" },
      isActive: true, createdAt: now, updatedAt: now,
    };
    const member: TenantMember = {
      id: randomUUID(), tenantId: tenant.id, userId: id,
      role: "owner", canOriginate: true, isActive: true,
      joinedAt: now, updatedAt: now,
    };

    this.users.set(id, structuredClone(user));
    this.legalAcceptances.set(termsAcceptance.id, structuredClone(termsAcceptance));
    this.legalAcceptances.set(privacyAcceptance.id, structuredClone(privacyAcceptance));
    this.tenants.set(tenant.id, structuredClone(tenant));
    this.tenantMembers.set(member.id, structuredClone(member));

    return {
      user: structuredClone(user),
      acceptances: [structuredClone(termsAcceptance), structuredClone(privacyAcceptance)],
      tenant: structuredClone(tenant),
      member: structuredClone(member),
    };
  }

  async getFormalizationDocuments(userId: string): Promise<FormalizationDocumentsResult> {
    const user = await this.getUser(userId);
    if (!user) {
      throw new Error("Usuario no encontrado.");
    }

    const requires = isRoleSubjectToFormalization(user.role);
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || (user as any).accountHolder || user.email!;

    if (!requires) {
      return {
        requiresFormalization: false,
        isFormalized: true,
        message: "El rol del usuario no requiere formalización de convenio.",
        user: {
          id: user.id,
          email: user.email!,
          name: fullName,
          role: user.role,
        },
        requiredDocuments: [],
        documents: [],
      };
    }

    const status = await this.isUserFormalized(user.id, user.role);
    const requiredDocs = getRequiredFormalizationDocuments(user.role);

    const personalizedData: PersonalizedAgreementData = derivePersonalizedAgreementData(user);

    const documentItems: FormalizationDocumentItem[] = [];
    for (const docType of requiredDocs) {
      const docVer = (await this.getLegalDocumentVersion(`${docType}:1.0`)) || getApprovedLegalDocument(docType, "1.0");
      if (!docVer) continue;

      if (docType === "convenio") {
        const personalizedContent = buildPersonalizedAgreement(docVer.content, personalizedData);
        documentItems.push({
          id: docVer.id,
          document: docVer.document,
          title: docVer.title,
          version: docVer.version,
          content: personalizedContent,
          contentSha256: docVer.contentSha256,
          effectiveAt: docVer.effectiveAt,
          isPrivate: true,
          personalized: true,
          incorporatedData: personalizedData,
        });
      } else {
        documentItems.push({
          id: docVer.id,
          document: docVer.document,
          title: docVer.title,
          version: docVer.version,
          content: docVer.content,
          contentSha256: docVer.contentSha256,
          effectiveAt: docVer.effectiveAt,
          isPrivate: true,
          personalized: false,
        });
      }
    }

    return {
      requiresFormalization: true,
      isFormalized: status.isFormalized,
      user: {
        id: user.id,
        email: user.email!,
        name: fullName,
        role: user.role,
      },
      requiredDocuments: requiredDocs,
      documents: documentItems,
    };
  }

  async getFormalizationStatus(userId: string): Promise<FormalizationStatusResult> {
    const user = await this.getUser(userId);
    if (!user) {
      return {
        requiresFormalization: false,
        isFormalized: false,
        formalizedAt: null,
        requiredDocuments: [],
        acceptedDocuments: [],
      };
    }

    const requires = isRoleSubjectToFormalization(user.role);
    if (!requires) {
      return {
        requiresFormalization: false,
        isFormalized: true,
        formalizedAt: null,
        requiredDocuments: [],
        acceptedDocuments: [],
      };
    }

    const status = await this.isUserFormalized(user.id, user.role);
    return {
      requiresFormalization: true,
      isFormalized: status.isFormalized,
      formalizedAt: status.formalizedAt || null,
      requiredDocuments: getRequiredFormalizationDocuments(user.role),
      acceptedDocuments: status.acceptedDocuments,
    };
  }

  async createOrResendFormalizationOtp(params: {
    userId: string;
    confirmedDocuments: Array<{ document: string; version: string }>;
  }): Promise<CreateFormalizationOtpResult> {
    return await this.withUserLock(params.userId, async () => {
      const user = await this.getUser(params.userId);
      if (!user) {
        return { success: false, statusCode: 404, error: "Usuario no encontrado." };
      }

      if (!isRoleSubjectToFormalization(user.role)) {
        return { success: false, statusCode: 400, error: "El rol del usuario no requiere formalización." };
      }

      // Identity of a company and its signer must be complete BEFORE issuing OTP.
      // An account holder cannot claim another person's representation by typing
      // their name in the company field and receiving OTP at their own mailbox.
      const companyIdentityError = validateCompanyAgreementIdentity(derivePersonalizedAgreementData(user));
      if (companyIdentityError) {
        return { success: false, statusCode: 409, error: companyIdentityError };
      }

      const status = await this.isUserFormalized(user.id, user.role);
      if (status.isFormalized) {
        return { success: false, statusCode: 400, error: "El usuario ya ha formalizado su Convenio." };
      }

      const validation = validateFormalizationConfirmation(user.role, params.confirmedDocuments);
      if (!validation.valid) {
        return { success: false, statusCode: 400, error: validation.error };
      }

      const oneHourAgo = new Date(Date.now() - FORMALIZATION_OTP_WINDOW_MS);
      const recentCount = await this.countFormalizationOtpRequests(user.id, oneHourAgo);
      if (recentCount >= FORMALIZATION_OTP_MAX_REQUESTS_PER_WINDOW) {
        return {
          success: false,
          statusCode: 429,
          error: "Has superado el límite de solicitudes de código. Por favor intenta más tarde.",
        };
      }

      const now = new Date();

      const latestOtp = Array.from(this.formalizationOtpRequests.values())
        .filter((o) => o.userId === user.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

      if (latestOtp) {
        const resendAvailableAt = new Date(latestOtp.resendAvailableAt).getTime();
        if (now.getTime() < resendAvailableAt) {
          const remainingSeconds = Math.ceil((resendAvailableAt - now.getTime()) / 1000);
          return {
            success: false,
            statusCode: 429,
            error: `Debes esperar ${remainingSeconds} segundos antes de solicitar un nuevo código.`,
            resendAvailableAt: latestOtp.resendAvailableAt,
          };
        }
      }

      const previousActiveOtp = Array.from(this.formalizationOtpRequests.values())
        .filter((o) => o.userId === user.id && !o.consumed && !o.invalidated)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

      if (previousActiveOtp) {
        previousActiveOtp.invalidated = true;
        previousActiveOtp.invalidatedAt = now;
        this.formalizationOtpRequests.set(previousActiveOtp.id, structuredClone(previousActiveOtp));
      }

      const rawCode = generateOtpCode();
      const codeHash = hashOtpCode(rawCode);
      const expiresAt = new Date(now.getTime() + FORMALIZATION_OTP_EXPIRATION_MS);
      const resendAvailableAt = new Date(now.getTime() + FORMALIZATION_OTP_COOLDOWN_MS);
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || (user as any).accountHolder || user.email!;

      const personalizedData: PersonalizedAgreementData = derivePersonalizedAgreementData(user);

      const documentsSnapshot = validation.catalogDocs!.map((d) => {
        if (d.document === "convenio") {
          const personalizedText = buildPersonalizedAgreement(d.content, personalizedData);
          const personalizedSha = createHash("sha256").update(personalizedText, "utf8").digest("hex");
          return {
            id: d.id,
            document: d.document,
            version: d.version,
            title: d.title,
            templateSha256: d.contentSha256,
            contentSha256: d.contentSha256,
            personalizedContent: personalizedText,
            personalizedSha256: personalizedSha,
            incorporatedData: personalizedData,
          };
        }
        return {
          id: d.id,
          document: d.document,
          version: d.version,
          title: d.title,
          contentSha256: d.contentSha256,
          content: d.content,
        };
      });

      const newOtp: FormalizationOtpRequest = {
        id: randomUUID(),
        userId: user.id,
        userEmail: user.email!,
        userName: fullName,
        userRole: user.role,
        documentsSnapshot,
        codeHash,
        attempts: 0,
        maxAttempts: FORMALIZATION_OTP_MAX_ATTEMPTS,
        expiresAt,
        resendAvailableAt,
        consumed: false,
        consumedAt: null,
        invalidated: false,
        invalidatedAt: null,
        createdAt: now,
      };

      this.formalizationOtpRequests.set(newOtp.id, structuredClone(newOtp));

      return {
        success: true,
        statusCode: 200,
        otp: structuredClone(newOtp),
        rawCode,
        documentsForEmail: validation.catalogDocs!.map((d) => ({ title: d.title, version: d.version })),
      };
    });
  }

  async invalidateFormalizationOtp(otpId: string, reason?: string): Promise<void> {
    const existing = this.formalizationOtpRequests.get(otpId);
    if (existing) {
      existing.invalidated = true;
      existing.invalidatedAt = new Date();
      this.formalizationOtpRequests.set(otpId, structuredClone(existing));
    }
  }

  async verifyAndFormalizeAgreementWithOtp(params: {
    userId: string;
    code: string;
    confirmedDocuments: Array<{ document: string; version: string }>;
    ipAddress: string;
    userAgent: string;
  }): Promise<VerifyFormalizationOtpResult> {
    return await this.withUserLock(params.userId, async () => {
      const user = await this.getUser(params.userId);
      if (!user) {
        return { success: false, statusCode: 404, error: "Usuario no encontrado." };
      }

      const activeOtp = Array.from(this.formalizationOtpRequests.values())
        .filter((o) => o.userId === user.id && !o.consumed && !o.invalidated)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

      if (!activeOtp) {
        return {
          success: false,
          statusCode: 400,
          error: "No se encontró una solicitud activa de formalización para este usuario.",
        };
      }

      const now = new Date();

      if (activeOtp.attempts >= activeOtp.maxAttempts) {
        activeOtp.invalidated = true;
        activeOtp.invalidatedAt = now;
        this.formalizationOtpRequests.set(activeOtp.id, structuredClone(activeOtp));
        return {
          success: false,
          statusCode: 400,
          error: "Has superado el límite máximo de 5 intentos fallidos. Solicita un nuevo código.",
          remainingAttempts: 0,
        };
      }

      if (now.getTime() > new Date(activeOtp.expiresAt).getTime()) {
        activeOtp.invalidated = true;
        activeOtp.invalidatedAt = now;
        this.formalizationOtpRequests.set(activeOtp.id, structuredClone(activeOtp));
        return {
          success: false,
          statusCode: 400,
          error: "El código de verificación ha expirado. Solicita un nuevo código.",
        };
      }

      // Check identity drift
      const currentUserName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || (user as any).accountHolder || user.email!;
      if (
        user.email !== activeOtp.userEmail ||
        currentUserName !== activeOtp.userName ||
        user.role !== activeOtp.userRole
      ) {
        activeOtp.invalidated = true;
        activeOtp.invalidatedAt = now;
        this.formalizationOtpRequests.set(activeOtp.id, structuredClone(activeOtp));
        return {
          success: false,
          statusCode: 400,
          error: "Los datos de identidad (nombre, correo o rol) han cambiado desde que se solicitó el código. Debes reiniciar el proceso de formalización.",
          requiresRestart: true,
        };
      }

      const pendingCompanySnapshot = (activeOtp.documentsSnapshot as any[])?.find((d) => d.document === "convenio");
      if (hasCompanyAgreementIdentityDrift(user, pendingCompanySnapshot?.incorporatedData)) {
        activeOtp.invalidated = true;
        activeOtp.invalidatedAt = now;
        this.formalizationOtpRequests.set(activeOtp.id, structuredClone(activeOtp));
        return { success: false, statusCode: 409, requiresRestart: true,
          error: "Los datos de la empresa o de su representante cambiaron desde la emisión del OTP. Revisa el Convenio y solicita un nuevo código." };
      }

      // Validate documents and active versions
      const validation = validateFormalizationConfirmation(activeOtp.userRole, params.confirmedDocuments);
      if (!validation.valid) {
        return { success: false, statusCode: 400, error: validation.error };
      }

      const validatedCatalogDocs: LegalDocumentVersionDb[] = [];
      for (const conf of params.confirmedDocuments) {
        const activeDoc = getActiveFormalizationDocument(conf.document);
        if (!activeDoc || activeDoc.version !== conf.version) {
          return {
            success: false,
            statusCode: 400,
            error: `La versión '${conf.version}' para el documento '${conf.document}' no está habilitada actualmente.`,
          };
        }

        const docId = `${conf.document}:${conf.version}`;
        const persisted = this.legalDocumentVersions.get(docId);
        if (!persisted) {
          return {
            success: false,
            statusCode: 400,
            error: `La versión persistida no se encuentra disponible: ${docId}`,
          };
        }

        if (persisted.id !== docId || persisted.document !== conf.document || persisted.version !== conf.version) {
          return {
            success: false,
            statusCode: 400,
            error: `Discrepancia en la identidad del documento persistido: ${docId}`,
          };
        }

        const recomputedSha256 = createHash("sha256").update(persisted.content || "", "utf8").digest("hex");
        if (recomputedSha256 !== persisted.contentSha256) {
          return {
            success: false,
            statusCode: 400,
            error: `Discrepancia de integridad en el contenido persistido: ${docId}`,
          };
        }

        if (recomputedSha256 !== activeDoc.contentSha256 || persisted.contentSha256 !== activeDoc.contentSha256) {
          return {
            success: false,
            statusCode: 400,
            error: `Discrepancia de integridad con el catálogo activo: ${docId}`,
          };
        }

        const snapshot = (activeOtp.documentsSnapshot as any[]).find((s) => s.document === conf.document);
        if (
          !snapshot ||
          snapshot.id !== docId ||
          snapshot.version !== conf.version ||
          snapshot.contentSha256 !== activeDoc.contentSha256 ||
          snapshot.contentSha256 !== recomputedSha256
        ) {
          return {
            success: false,
            statusCode: 400,
            error: "Las versiones o el contenido de los documentos cambiaron desde la solicitud del código. Solicita un nuevo código.",
          };
        }

        validatedCatalogDocs.push(persisted);
      }

      // Constant-time HMAC code verification
      const isMatch = verifyOtpCode(params.code, activeOtp.codeHash);
      if (!isMatch) {
        activeOtp.attempts += 1;
        const limitReached = activeOtp.attempts >= activeOtp.maxAttempts;
        if (limitReached) {
          activeOtp.invalidated = true;
          activeOtp.invalidatedAt = now;
        }
        this.formalizationOtpRequests.set(activeOtp.id, structuredClone(activeOtp));

        const remaining = Math.max(0, activeOtp.maxAttempts - activeOtp.attempts);
        return {
          success: false,
          statusCode: 400,
          error: limitReached
            ? "Has superado el límite máximo de 5 intentos fallidos. Solicita un nuevo código."
            : `Código incorrecto. Te quedan ${remaining} ${remaining === 1 ? "intento" : "intentos"}.`,
          remainingAttempts: remaining,
        };
      }

      // Mark OTP as consumed
      activeOtp.consumed = true;
      activeOtp.consumedAt = now;
      this.formalizationOtpRequests.set(activeOtp.id, structuredClone(activeOtp));

      // Create legal acceptances and immutable snapshots
      const createdAcceptances: LegalAcceptance[] = [];
      const createdSnapshots: PersonalizedDocumentSnapshot[] = [];
      for (const doc of validatedCatalogDocs) {
        const acceptance: LegalAcceptance = {
          id: randomUUID(),
          userId: activeOtp.userId,
          userEmail: activeOtp.userEmail,
          userName: activeOtp.userName,
          documentId: doc.id,
          document: doc.document,
          version: doc.version,
          contentSha256: doc.contentSha256,
          acceptanceType: `accept_${doc.document.replace(/-/g, "_")}`,
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
          acceptedAt: now,
        };
        this.legalAcceptances.set(acceptance.id, structuredClone(acceptance));
        createdAcceptances.push(structuredClone(acceptance));

        // Create immutable snapshot for convenio
        if (doc.document === "convenio") {
          const rawSnapshot = (activeOtp.documentsSnapshot as any[]).find((s) => s.document === "convenio");
          const finalPersonalizedText = buildPersonalizedAgreement(
            doc.content,
            rawSnapshot?.incorporatedData || {
              fullName: activeOtp.userName,
              email: activeOtp.userEmail,
              role: activeOtp.userRole,
            },
            {
              acceptedAt: now,
              ipAddress: params.ipAddress,
              userAgent: params.userAgent,
              otpMethod: "Correo Electrónico (OTP)",
              otpRequestId: activeOtp.id,
            }
          );
          const finalSha256 = createHash("sha256").update(finalPersonalizedText, "utf8").digest("hex");

          const snapshotObj: PersonalizedDocumentSnapshot = {
            id: acceptance.id,
            document: "convenio",
            version: doc.version,
            title: doc.title,
            templateSha256: doc.contentSha256,
            personalizedSha256: finalSha256,
            personalizedContent: finalPersonalizedText,
            incorporatedData: rawSnapshot?.incorporatedData,
            evidence: {
              acceptedAt: now.toISOString(),
              ipAddress: params.ipAddress,
              userAgent: params.userAgent,
              otpMethod: "Correo Electrónico (OTP)",
            },
          };
          this.personalizedSnapshots.set(acceptance.id, snapshotObj);
          createdSnapshots.push(snapshotObj);
        }
      }

      return {
        success: true,
        statusCode: 200,
        acceptances: createdAcceptances,
        snapshots: createdSnapshots,
      };
    });
  }

  async getLatestFormalizationOtpByUser(userId: string): Promise<FormalizationOtpRequest | undefined> {
    const otps = Array.from(this.formalizationOtpRequests.values())
      .filter((o) => o.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return otps[0] ? structuredClone(otps[0]) : undefined;
  }

  async countFormalizationOtpRequests(userId: string, since: Date): Promise<number> {
    const sinceTime = since.getTime();
    return Array.from(this.formalizationOtpRequests.values()).filter(
      (o) => o.userId === userId && new Date(o.createdAt).getTime() >= sinceTime,
    ).length;
  }

  async isUserFormalized(userId: string, role?: string): Promise<{ isFormalized: boolean; formalizedAt?: Date; acceptedDocuments: string[] }> {
    let userRole = role;
    if (!userRole) {
      const user = await this.getUser(userId);
      userRole = user?.role;
    }
    const requiredDocs = getRequiredFormalizationDocuments(userRole);
    if (requiredDocs.length === 0) {
      return { isFormalized: true, acceptedDocuments: [] };
    }

    const acceptances = await this.getLegalAcceptancesByUser(userId);
    const acceptedDocsMap = new Map<string, Date>();
    for (const acc of acceptances) {
      if (requiredDocs.includes(acc.document) && !acceptedDocsMap.has(acc.document)) {
        acceptedDocsMap.set(acc.document, new Date(acc.acceptedAt));
      }
    }

    const allAccepted = requiredDocs.every((doc) => acceptedDocsMap.has(doc));
    if (!allAccepted) {
      return {
        isFormalized: false,
        acceptedDocuments: Array.from(acceptedDocsMap.keys()),
      };
    }

    let latestDate = new Date(0);
    for (const doc of requiredDocs) {
      const d = acceptedDocsMap.get(doc)!;
      if (d.getTime() > latestDate.getTime()) {
        latestDate = d;
      }
    }

    return {
      isFormalized: true,
      formalizedAt: latestDate,
      acceptedDocuments: Array.from(acceptedDocsMap.keys()),
    };
  }

  async createCommercialAuditLog(logData: any): Promise<any> {
    const id = logData.id || randomUUID();
    const log = {
      ...logData,
      id,
      createdAt: logData.createdAt || new Date(),
    };
    this.commercialAuditLogs.set(id, log);
    return log;
  }

  async getCommercialAuditLogs(filters?: { entityType?: string; entityId?: string; limit?: number; offset?: number }): Promise<any[]> {
    let logs = Array.from(this.commercialAuditLogs.values());
    if (filters?.entityType) {
      logs = logs.filter(l => l.entityType === filters.entityType);
    }
    if (filters?.entityId) {
      logs = logs.filter(l => l.entityId === filters.entityId);
    }
    return logs.sort((a, b) => {
      const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return diff !== 0 ? diff : String(b.id).localeCompare(String(a.id));
    }).slice(filters?.offset ?? 0, filters?.limit === undefined ? undefined : (filters?.offset ?? 0) + filters.limit);
  }

  async updateUserOperationalStatus(params: {
    userId: string;
    targetStatus: UserOperationalStatus;
    changedBy: string;
    reason: string;
    notes?: string;
  }): Promise<User> {
    const user = this.users.get(params.userId);
    if (!user) {
      throw new Error("Usuario no encontrado");
    }

    const previousStatus = (user.status as UserOperationalStatus) || (user.isActive ? 'active' : 'inactive');
    const newIsActive = params.targetStatus === 'active';
    const now = new Date();

    const updatedUser: User = {
      ...user,
      status: params.targetStatus,
      isActive: newIsActive,
      statusChangedAt: now,
      statusChangedBy: params.changedBy,
      statusChangeReason: params.reason,
      statusChangeNotes: params.notes || null,
      updatedAt: now,
    };
    this.users.set(params.userId, updatedUser);

    const action = params.targetStatus === 'active' 
      ? 'reactivate' 
      : params.targetStatus === 'suspended' 
        ? 'suspend' 
        : 'deactivate';

    await this.createCommercialAuditLog({
      entityType: 'user',
      entityId: params.userId,
      clientId: null,
      brokerId: user.role === 'broker' || user.role === 'master_broker' ? user.id : null,
      performedBy: params.changedBy,
      action,
      previousState: previousStatus,
      newState: params.targetStatus,
      metadata: {
        reason: params.reason,
        notes: params.notes || null,
        targetRole: user.role,
        targetEmail: user.email,
        previousIsActive: user.isActive,
        newIsActive,
      },
      createdAt: now,
    });

    return updatedUser;
  }

  async createUserStatusRequest(data: {
    requesterId: string;
    targetUserId: string;
    requestedStatus: UserStatusRequestAction;
    reason: string;
    notes?: string;
  }): Promise<UserStatusRequest> {
    // Unique partial index invariant: idx_usr_req_unique_pending
    if (await this.hasPendingStatusRequest({ requesterId: data.requesterId, targetUserId: data.targetUserId, requestedStatus: data.requestedStatus })) {
      const err: any = new Error('duplicate key value violates unique constraint "idx_usr_req_unique_pending"');
      err.code = '23505';
      err.constraint = 'idx_usr_req_unique_pending';
      throw err;
    }

    const id = randomUUID();
    const now = new Date();
    const req: UserStatusRequest = {
      id,
      requesterId: data.requesterId,
      targetUserId: data.targetUserId,
      requestedStatus: data.requestedStatus,
      reason: data.reason,
      notes: data.notes || null,
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      reviewNotes: null,
      createdAt: now,
      updatedAt: now,
    };
    this.userStatusRequests.set(id, req);
    return req;
  }

  async getUserStatusRequest(id: string): Promise<UserStatusRequest | undefined> {
    return this.userStatusRequests.get(id);
  }

  async getUserStatusRequests(filters?: {
    requesterId?: string;
    targetUserId?: string;
    status?: UserStatusRequestStatus;
  }): Promise<(UserStatusRequest & { requester?: User; targetUser?: User; reviewer?: User })[]> {
    let list = Array.from(this.userStatusRequests.values());
    if (filters?.requesterId) list = list.filter(r => r.requesterId === filters.requesterId);
    if (filters?.targetUserId) list = list.filter(r => r.targetUserId === filters.targetUserId);
    if (filters?.status) list = list.filter(r => r.status === filters.status);

    list.sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());

    return list.map(r => ({
      ...r,
      requester: this.users.get(r.requesterId),
      targetUser: this.users.get(r.targetUserId),
      reviewer: r.reviewedBy ? this.users.get(r.reviewedBy) : undefined,
    }));
  }

  async hasPendingStatusRequest(params: {
    requesterId: string;
    targetUserId: string;
    requestedStatus: UserStatusRequestAction;
  }): Promise<boolean> {
    for (const r of this.userStatusRequests.values()) {
      if (
        r.requesterId === params.requesterId &&
        r.targetUserId === params.targetUserId &&
        r.requestedStatus === params.requestedStatus &&
        r.status === 'pending'
      ) {
        return true;
      }
    }
    return false;
  }

  async resolveUserStatusRequest(params: {
    requestId: string;
    resolution: 'approved' | 'rejected';
    reviewedBy: string;
    reviewNotes?: string;
  }): Promise<UserStatusRequest> {
    const req = this.userStatusRequests.get(params.requestId);
    if (!req) {
      throw new Error("Solicitud no encontrada");
    }
    if (req.status !== 'pending') {
      throw new Error(`La solicitud ya fue resuelta previamente (estado: ${req.status})`);
    }
    const now = new Date();
    const updated: UserStatusRequest = {
      ...req,
      status: params.resolution,
      reviewedBy: params.reviewedBy,
      reviewedAt: now,
      reviewNotes: params.reviewNotes || null,
      updatedAt: now,
    };
    this.userStatusRequests.set(params.requestId, updated);
    return updated;
  }

  async upsertUser(userData: UpsertUser, replitId?: string): Promise<User> {
    const targetId = replitId || (userData as any).id;
    // If targetId is provided, use it as the user ID (for Replit Auth or explicit user ID)
    if (targetId) {
      const existingUser = this.users.get(targetId);
      
      if (existingUser) {
        const updatedUser = {
          ...existingUser,
          ...userData,
          id: targetId,
          updatedAt: new Date(),
        };
        this.users.set(targetId, updatedUser);
        return updatedUser;
      }

      const user: User = {
        ...userData,
        id: targetId,
        email: userData.email ?? null,
        firstName: userData.firstName ?? null,
        lastName: userData.lastName ?? null,
        profileImageUrl: userData.profileImageUrl ?? null,
        masterBrokerId: userData.masterBrokerId ?? null,
        role: userData.role || "broker",
        accessStatus: userData.accessStatus ?? "free",
        customLogo: userData.customLogo ?? null,
        brandName: userData.brandName ?? null,
        primaryColor: userData.primaryColor ?? null,
        secondaryColor: userData.secondaryColor ?? null,
        isWhiteLabel: userData.isWhiteLabel ?? false,
        autoRegisterBrokers: userData.autoRegisterBrokers ?? false,
        profileType: userData.profileType ?? null,
        profileData: userData.profileData ?? {},
        isActive: userData.isActive ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.users.set(targetId, user);
      return user;
    }

    // Regular behavior - find by email
    const existingUser = Array.from(this.users.values()).find(u => u.email === userData.email);
    
    if (existingUser) {
      const updatedUser = {
        ...existingUser,
        ...userData,
        updatedAt: new Date(),
      };
      this.users.set(existingUser.id, updatedUser);
      return updatedUser;
    }

    const id = randomUUID();
    const user: User = {
      ...userData,
      id,
      email: userData.email ?? null,
      firstName: userData.firstName ?? null,
      lastName: userData.lastName ?? null,
      profileImageUrl: userData.profileImageUrl ?? null,
      masterBrokerId: userData.masterBrokerId ?? null,
      role: userData.role || "broker",
      accessStatus: userData.accessStatus ?? "free",
      customLogo: userData.customLogo ?? null,
      brandName: userData.brandName ?? null,
      primaryColor: userData.primaryColor ?? null,
      secondaryColor: userData.secondaryColor ?? null,
      isWhiteLabel: userData.isWhiteLabel ?? false,
      autoRegisterBrokers: userData.autoRegisterBrokers ?? false,
      profileType: userData.profileType ?? null,
      profileData: userData.profileData ?? {},
      isActive: userData.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(id, user);
    return user;
  }

  async updateUser(id: string, userData: Partial<UpsertUser>): Promise<User | undefined> {
    const existingUser = this.users.get(id);
    if (!existingUser) return undefined;

    // Deep merge profileData to preserve existing nested fields with null-safety
    const priorProfileData = existingUser.profileData ?? {};
    const mergedProfileData = userData.profileData
      ? {
          ...priorProfileData,
          ...userData.profileData,
          // Merge nested address object if provided
          ...(userData.profileData.address && {
            address: {
              ...(priorProfileData.address || {}),
              ...userData.profileData.address,
            },
          }),
        }
      : priorProfileData;

    // Strip operational status fields to prevent bypass of central governance
    const {
      status: _status,
      isActive: _isActive,
      statusChangedAt: _statusChangedAt,
      statusChangedBy: _statusChangedBy,
      statusChangeReason: _statusChangeReason,
      statusChangeNotes: _statusChangeNotes,
      ...safeUserData
    } = userData as any;

    const updatedUser = {
      ...existingUser,
      ...safeUserData,
      profileData: mergedProfileData,
      updatedAt: new Date(),
    };
    this.users.set(id, updatedUser);
    return updatedUser;
  }

  async getUsersByMasterBroker(masterBrokerId: string): Promise<User[]> {
    return Array.from(this.users.values()).filter(u => u.masterBrokerId === masterBrokerId);
  }

  // Client operations
  async getClients(filters?: string | { brokerId?: string; tenantId?: string; tenantIds?: string[] }): Promise<Client[]> {
    let allClients = Array.from(this.clients.values());
    if (!filters) return allClients;
    if (typeof filters === "string") {
      return allClients.filter(c => c.brokerId === filters);
    }
    if (filters.tenantIds && filters.tenantIds.length > 0) {
      allClients = allClients.filter(c => c.tenantId && filters.tenantIds!.includes(c.tenantId));
    } else if (filters.tenantId) {
      allClients = allClients.filter(c => c.tenantId === filters.tenantId);
    }
    if (filters.brokerId) {
      allClients = allClients.filter(c => c.brokerId === filters.brokerId);
    }
    return allClients;
  }

  async getClient(id: string): Promise<Client | undefined> {
    return this.clients.get(id);
  }

  async createClient(clientData: InsertClient): Promise<Client> {
    const id = randomUUID();
    const client: Client = {
      ...clientData,
      id,
      tenantId: clientData.tenantId ?? null,
      createdBy: clientData.createdBy ?? null,
      email: clientData.email ?? null,
      phone: clientData.phone ?? null,
      street: clientData.street ?? null,
      number: clientData.number ?? null,
      interior: clientData.interior ?? null,
      postalCode: clientData.postalCode ?? null,
      state: clientData.state ?? null,
      firstName: clientData.firstName ?? null,
      lastName: clientData.lastName ?? null,
      businessName: clientData.businessName ?? null,
      industry: clientData.industry ?? null,
      yearsInBusiness: clientData.yearsInBusiness ?? null,
      legalRepresentative: clientData.legalRepresentative ?? null,
      curp: clientData.curp ?? null,
      notes: clientData.notes ?? null,
      guarantors: clientData.guarantors || [],
      guarantees: clientData.guarantees || [],
      profilingData: clientData.profilingData ?? {},
      ingresoMensualPromedio: clientData.ingresoMensualPromedio ?? null,
      edadCliente: clientData.edadCliente ?? null,
      estadoCivil: clientData.estadoCivil ?? null,
      nivelEducativo: clientData.nivelEducativo ?? null,
      nivelEducacionAccionista: clientData.nivelEducacionAccionista ?? null,
      experienciaCrediticia: clientData.experienciaCrediticia ?? null,
      objetivoCredito: clientData.objetivoCredito ?? null,
      plazoDeseado: clientData.plazoDeseado ?? null,
      capacidadPago: clientData.capacidadPago ?? null,
      ingresosFamiliares: clientData.ingresosFamiliares ?? null,
      dependientesEconomicos: clientData.dependientesEconomicos ?? null,
      tipoVivienda: clientData.tipoVivienda ?? null,
      antiguedadEmpleo: clientData.antiguedadEmpleo ?? null,
      sectoreEconomico: clientData.sectoreEconomico ?? null,
      tiempoActividad: clientData.tiempoActividad ?? null,
      clientesBanco: clientData.clientesBanco ?? null,
      productosFinancieros: clientData.productosFinancieros ?? null,
      montoSolicitado: clientData.montoSolicitado ?? null,
      garantias: clientData.garantias ?? null,
      historialPagos: clientData.historialPagos ?? null,
      referenciasComerciales: clientData.referenciasComerciales ?? null,
      egresoMensualPromedio: clientData.egresoMensualPromedio ?? null,
      ingresoAnual: clientData.ingresoAnual ?? null,
      participacionVentasGobierno: clientData.participacionVentasGobierno ?? null,
      ventasTerminalBancaria: clientData.ventasTerminalBancaria ?? null,
      buroAccionistaPrincipal: clientData.buroAccionistaPrincipal ?? null,
      buroEmpresa: clientData.buroEmpresa ?? null,
      atrasosDeudas: clientData.atrasosDeudas ?? null,
      atrasosDetalles: clientData.atrasosDetalles ?? null,
      garantia: clientData.garantia ?? null,
      garantiaDetalles: clientData.garantiaDetalles ?? {},
      avalObligadoSolidario: clientData.avalObligadoSolidario ?? null,
      satCiec: clientData.satCiec ?? null,
      estadosFinancieros: clientData.estadosFinancieros ?? null,
      opinionCumplimiento: clientData.opinionCumplimiento ?? null,
      opinionDetalles: clientData.opinionDetalles ?? null,
      creditosVigentes: clientData.creditosVigentes ?? null,
      creditosVigentesDetalles: clientData.creditosVigentesDetalles ?? [],
      puesto: clientData.puesto ?? null,
      antiguedadLaboral: clientData.antiguedadLaboral ?? null,
      ingresoMensualPromedioComprobables: clientData.ingresoMensualPromedioComprobables ?? null,
      ingresoMensualPromedioNoComprobables: clientData.ingresoMensualPromedioNoComprobables ?? null,
      gastosFijosMensualesPromedio: clientData.gastosFijosMensualesPromedio ?? null,
      buroPersonaFisica: clientData.buroPersonaFisica ?? null,
      atrasosDeudasBuro: clientData.atrasosDeudasBuro ?? null,
      atrasosDeudasBuroDetalles: clientData.atrasosDeudasBuroDetalles ?? null,
      cuentaConGarantiaFisica: clientData.cuentaConGarantiaFisica ?? null,
      garantiaFisicaDetalles: clientData.garantiaFisicaDetalles ?? {},
      tieneAvalObligadoSolidarioFisica: clientData.tieneAvalObligadoSolidarioFisica ?? null,
      creditosVigentesFisica: clientData.creditosVigentesFisica ?? null,
      creditosVigentesFisicaDetalles: clientData.creditosVigentesFisicaDetalles ?? [],
      observacionesAdicionalesFisica: clientData.observacionesAdicionalesFisica ?? null,
      nombreComercial: clientData.nombreComercial ?? null,
      ocupacion: clientData.ocupacion ?? null,
      direccionNegocioAplica: clientData.direccionNegocioAplica ?? null,
      esMismaDireccionNegocio: clientData.esMismaDireccionNegocio ?? null,
      calleNegocio: clientData.calleNegocio ?? null,
      numeroNegocio: clientData.numeroNegocio ?? null,
      interiorNegocio: clientData.interiorNegocio ?? null,
      codigoPostalNegocio: clientData.codigoPostalNegocio ?? null,
      estadoNegocio: clientData.estadoNegocio ?? null,
      ingresoMensualPromedioComprobablesSinSat: clientData.ingresoMensualPromedioComprobablesSinSat ?? null,
      ingresoMensualPromedioNoComprobablesSinSat: clientData.ingresoMensualPromedioNoComprobablesSinSat ?? null,
      gastosFijosMensualesPromedioSinSat: clientData.gastosFijosMensualesPromedioSinSat ?? null,
      buroPersonaFisicaSinSat: clientData.buroPersonaFisicaSinSat ?? null,
      atrasosDeudasBuroSinSat: clientData.atrasosDeudasBuroSinSat ?? null,
      atrasosDeudasBuroDetallesSinSat: clientData.atrasosDeudasBuroDetallesSinSat ?? null,
      cuentaConGarantiaSinSat: clientData.cuentaConGarantiaSinSat ?? null,
      garantiaSinSatDetalles: clientData.garantiaSinSatDetalles ?? {},
      tieneAvalObligadoSolidarioSinSat: clientData.tieneAvalObligadoSolidarioSinSat ?? null,
      creditosVigentesSinSat: clientData.creditosVigentesSinSat ?? null,
      creditosVigentesSinSatDetalles: clientData.creditosVigentesSinSatDetalles ?? [],
      observacionesAdicionalesSinSat: clientData.observacionesAdicionalesSinSat ?? null,
      originOpportunity: clientData.originOpportunity ?? null,
      isActive: clientData.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.clients.set(id, client);
    return client;
  }

  async updateClient(id: string, clientData: Partial<InsertClient>): Promise<Client | undefined> {
    const existing = this.clients.get(id);
    if (!existing) return undefined;

    const updated = {
      ...existing,
      ...clientData,
      updatedAt: new Date(),
    };
    this.clients.set(id, updated);
    return updated;
  }

  async deleteClient(id: string): Promise<boolean> {
    return this.clients.delete(id);
  }

  // Client Credit History operations
  async createClientCreditHistory(historyData: InsertClientCreditHistory): Promise<ClientCreditHistory> {
    const id = `history-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const history: ClientCreditHistory = {
      id,
      ...historyData,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.clientCreditHistories.set(id, history);
    return history;
  }

  async getClientCreditHistories(clientId: string): Promise<ClientCreditHistory[]> {
    return Array.from(this.clientCreditHistories.values())
      .filter(history => history.clientId === clientId);
  }

  // Credit operations
  async getCredits(filters?: { brokerId?: string; clientId?: string; status?: string; statuses?: string[]; from?: Date; to?: Date; tenantId?: string; tenantIds?: string[] }): Promise<Credit[]> {
    let credits = Array.from(this.credits.values());
    
    if (filters?.tenantIds && filters.tenantIds.length > 0) {
      credits = credits.filter(c => c.tenantId && filters.tenantIds!.includes(c.tenantId));
    } else if (filters?.tenantId) {
      credits = credits.filter(c => c.tenantId === filters.tenantId);
    }

    // Backward compatibility: convert status to statuses
    const normalizedStatuses = filters?.statuses || (filters?.status ? [filters.status] : undefined);
    
    if (filters?.brokerId) {
      credits = credits.filter(c => c.brokerId === filters.brokerId);
    }
    if (filters?.clientId) {
      credits = credits.filter(c => c.clientId === filters.clientId);
    }
    if (normalizedStatuses && normalizedStatuses.length > 0) {
      credits = credits.filter(c => normalizedStatuses.includes(c.status));
    }
    if (filters?.from) {
      credits = credits.filter(c => c.createdAt && new Date(c.createdAt) >= filters.from!);
    }
    if (filters?.to) {
      credits = credits.filter(c => c.createdAt && new Date(c.createdAt) <= filters.to!);
    }
    
    return credits.sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
  }

  async getCredit(id: string): Promise<Credit | undefined> {
    return this.credits.get(id);
  }

  async createCredit(creditData: InsertCredit): Promise<Credit> {
    const explicitOfferId = (creditData as any).institutionProductId || (creditData as any).offerId;
    if (explicitOfferId) {
      const product = this.institutionProducts.get(explicitOfferId);
      if (!product) {
        throw new Error("La oferta especificada no existe.");
      }
      const versions = Array.from(this.institutionProductVersions.values()).filter(
        v => v.institutionProductId === explicitOfferId
      );
      if (!isOfferEligibleForRequests(product, versions)) {
        throw new Error("La oferta seleccionada se encuentra en borrador o no cuenta con una versión publicada vigente.");
      }
    }

    const id = randomUUID();
    let originMasterBrokerId: string | null = null;
    let inheritedFromSubmission = false;

    if (creditData.linkedSubmissionId) {
      const submission = this.creditSubmissionRequests.get(creditData.linkedSubmissionId);
      if (submission && typeof submission.originMasterBrokerId !== "undefined") {
        originMasterBrokerId = submission.originMasterBrokerId;
        inheritedFromSubmission = true;
      }
    }

    if (!inheritedFromSubmission) {
      if ((creditData as any).originMasterBrokerId !== undefined) {
        originMasterBrokerId = (creditData as any).originMasterBrokerId;
      } else {
        const brokerAtOrigination = this.users.get(creditData.brokerId);
        if (brokerAtOrigination?.role === "master_broker") {
          originMasterBrokerId = brokerAtOrigination.id;
        } else if (brokerAtOrigination?.role === "broker" && brokerAtOrigination.masterBrokerId) {
          const parentAtOrigination = this.users.get(brokerAtOrigination.masterBrokerId);
          originMasterBrokerId =
            parentAtOrigination?.role === "master_broker" ? parentAtOrigination.id : null;
        }
      }
    }

    const credit: Credit = {
      ...creditData,
      id,
      tenantId: creditData.tenantId ?? null,
      originMasterBrokerId,
      createdBy: creditData.createdBy ?? null,
      financialInstitutionId: creditData.financialInstitutionId ?? null,
      interestRate: creditData.interestRate ?? null,
      term: creditData.term ?? null,
      frequency: creditData.frequency ?? null,
      startDate: creditData.startDate ?? null,
      endDate: creditData.endDate ?? null,
      paymentAmount: creditData.paymentAmount ?? null,
      remainingBalance: creditData.remainingBalance ?? null,
      notes: creditData.notes ?? null,
      status: creditData.status || 'draft',
      paymentHistory: creditData.paymentHistory || [],
      amortizationTable: creditData.amortizationTable || [],
      documents: creditData.documents || [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.credits.set(id, credit);
    return credit;
  }

  async updateCredit(id: string, creditData: Partial<InsertCredit>): Promise<Credit | undefined> {
    const existing = this.credits.get(id);
    if (!existing) return undefined;

    const { originMasterBrokerId: _immutableOrigin, ...safeCreditData } = creditData as any;
    const updated = {
      ...existing,
      ...safeCreditData,
      updatedAt: new Date(),
    };
    this.credits.set(id, updated);
    return updated;
  }

  async getCreditsByStatus(status: string): Promise<Credit[]> {
    return Array.from(this.credits.values()).filter(c => c.status === status);
  }

  async getExpiringCredits(days: number): Promise<Credit[]> {
    const now = new Date();
    const futureDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    
    return Array.from(this.credits.values()).filter(c => {
      if (!c.endDate || c.status !== 'active') return false;
      const endDate = new Date(c.endDate);
      return endDate <= futureDate && endDate >= now;
    });
  }

  async countCreditsByStatus(filters: { brokerId?: string; masterBrokerId?: string; includeNetwork?: boolean; statuses?: string[] }): Promise<number> {
    let credits = Array.from(this.credits.values());
    
    // Filter by broker or master broker network
    if (filters.brokerId) {
      credits = credits.filter(c => c.brokerId === filters.brokerId);
    } else if (filters.masterBrokerId) {
      if (filters.includeNetwork) {
        // Get all brokers in the network
        const networkBrokers = await this.getUsersByMasterBroker(filters.masterBrokerId);
        const brokerIds = [...networkBrokers.map(b => b.id), filters.masterBrokerId];
        credits = credits.filter(c => brokerIds.includes(c.brokerId));
      } else {
        // Only master broker's own credits
        credits = credits.filter(c => c.brokerId === filters.masterBrokerId);
      }
    }
    
    // Filter by statuses
    if (filters.statuses && filters.statuses.length > 0) {
      credits = credits.filter(c => filters.statuses!.includes(c.status));
    }
    
    return credits.length;
  }

  async sumCreditAmounts(filters: { brokerId?: string; masterBrokerId?: string; includeNetwork?: boolean; statuses?: string[]; from?: Date; to?: Date }): Promise<string> {
    let credits = Array.from(this.credits.values());
    
    // Filter by broker or master broker network
    if (filters.brokerId) {
      credits = credits.filter(c => c.brokerId === filters.brokerId);
    } else if (filters.masterBrokerId) {
      if (filters.includeNetwork) {
        // Get all brokers in the network
        const networkBrokers = await this.getUsersByMasterBroker(filters.masterBrokerId);
        const brokerIds = [...networkBrokers.map(b => b.id), filters.masterBrokerId];
        credits = credits.filter(c => brokerIds.includes(c.brokerId));
      } else {
        // Only master broker's own credits
        credits = credits.filter(c => c.brokerId === filters.masterBrokerId);
      }
    }
    
    // Filter by statuses
    if (filters.statuses && filters.statuses.length > 0) {
      credits = credits.filter(c => filters.statuses!.includes(c.status));
    }
    
    // Filter by date range
    if (filters.from) {
      credits = credits.filter(c => c.createdAt && new Date(c.createdAt) >= filters.from!);
    }
    if (filters.to) {
      credits = credits.filter(c => c.createdAt && new Date(c.createdAt) <= filters.to!);
    }
    
    // Sum amounts (return as string for decimal precision)
    const total = credits.reduce((sum, credit) => sum + parseFloat(credit.amount || '0'), 0);
    return total.toFixed(2);
  }

  // Financial Institution operations
  async getFinancialInstitutions(userId?: string): Promise<FinancialInstitution[]> {
    let institutions = Array.from(this.financialInstitutions.values()).filter(f => f.isActive);
    
    if (userId) {
      // Return admin-created institutions and user's own institutions
      institutions = institutions.filter(f => 
        f.createdByAdmin || f.createdBy === userId
      );
    }
    
    return institutions;
  }

  async getFinancialInstitution(id: string): Promise<FinancialInstitution | undefined> {
    return this.financialInstitutions.get(id);
  }

  async createFinancialInstitution(institutionData: InsertFinancialInstitution): Promise<FinancialInstitution> {
    const id = (institutionData as any).id || randomUUID();
    const institution: FinancialInstitution = {
      ...institutionData,
      id,
      contactPerson: institutionData.contactPerson ?? null,
      email: institutionData.email ?? null,
      phone: institutionData.phone ?? null,
      openingCommissionRate: institutionData.openingCommissionRate ? String(institutionData.openingCommissionRate) : null,
      overrateCommissionRate: institutionData.overrateCommissionRate ? String(institutionData.overrateCommissionRate) : null,
      masterBrokerCommissionRate: institutionData.masterBrokerCommissionRate ? String(institutionData.masterBrokerCommissionRate) : null,
      brokerCommissionRate: institutionData.brokerCommissionRate ? String(institutionData.brokerCommissionRate) : null,
      additionalCosts: institutionData.additionalCosts ?? [],
      requirements: institutionData.requirements ?? {},
      products: institutionData.products ?? [],
      notes: institutionData.notes ?? null,
      createdByAdmin: institutionData.createdByAdmin ?? false,
      createdBy: institutionData.createdBy ?? null,
      isActive: institutionData.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.financialInstitutions.set(id, institution);
    return institution;
  }

  async updateFinancialInstitution(id: string, institutionData: Partial<InsertFinancialInstitution>): Promise<FinancialInstitution | undefined> {
    const existing = this.financialInstitutions.get(id);
    if (!existing) return undefined;

    const updated = {
      ...existing,
      ...institutionData,
      openingCommissionRate: institutionData.openingCommissionRate !== undefined ? 
        (institutionData.openingCommissionRate ? String(institutionData.openingCommissionRate) : null) : existing.openingCommissionRate,
      overrateCommissionRate: institutionData.overrateCommissionRate !== undefined ? 
        (institutionData.overrateCommissionRate ? String(institutionData.overrateCommissionRate) : null) : existing.overrateCommissionRate,
      masterBrokerCommissionRate: institutionData.masterBrokerCommissionRate !== undefined ? 
        (institutionData.masterBrokerCommissionRate ? String(institutionData.masterBrokerCommissionRate) : null) : existing.masterBrokerCommissionRate,
      brokerCommissionRate: institutionData.brokerCommissionRate !== undefined ? 
        (institutionData.brokerCommissionRate ? String(institutionData.brokerCommissionRate) : null) : existing.brokerCommissionRate,
      updatedAt: new Date(),
    };
    this.financialInstitutions.set(id, updated);
    return updated;
  }

  async deleteFinancialInstitution(id: string): Promise<boolean> {
    const inst = this.financialInstitutions.get(id);
    if (!inst) return false;

    // Verificar si tiene historial transaccional o versiones publicadas
    const hasCredits = Array.from(this.credits.values()).some(c => c.financialInstitutionId === id);
    const hasTargets = Array.from(this.creditSubmissionTargets.values()).some(t => t.financialInstitutionId === id);
    const hasPublishedProducts = Array.from(this.institutionProducts.values()).some(p => {
      if (p.institutionId !== id) return false;
      return Array.from(this.institutionProductVersions.values()).some(v =>
        (v.institutionProductId === p.id || v.offerId === p.id) &&
        (v.status === 'published' || v.status === 'superseded' || v.status === 'active')
      );
    });

    if (hasCredits || hasTargets || hasPublishedProducts) {
      // Desactivación lógica: NUNCA eliminar solicitudes, créditos ni versiones utilizadas
      this.financialInstitutions.set(id, { ...inst, isActive: false, updatedAt: new Date() });
      for (const [ipId, ip] of this.institutionProducts.entries()) {
        if (ip.institutionId === id) {
          this.institutionProducts.set(ipId, { ...ip, isActive: false, status: 'archived', updatedAt: new Date() });
        }
      }
      return true;
    }

    // Si no tiene historial transaccional ni regulatorio, permitir eliminación física limpia
    for (const [ipId, ip] of this.institutionProducts.entries()) {
      if (ip.institutionId === id) {
        for (const [vId, v] of this.institutionProductVersions.entries()) {
          if (v.institutionProductId === ipId || v.offerId === ipId) {
            this.institutionProductVersions.delete(vId);
          }
        }
        this.institutionProducts.delete(ipId);
      }
    }
    for (const [pId, p] of this.products.entries()) {
      if (p.institutionId === id) {
        this.products.delete(pId);
      }
    }
    return this.financialInstitutions.delete(id);
  }

  // Commission operations
  async getCommission(id: string): Promise<Commission | undefined> {
    return this.commissions.get(id);
  }

  async getCommissions(filtersOrBrokerId?: {
    brokerId?: string;
    masterBrokerId?: string;
    includeNetwork?: boolean;
    status?: string;
    statuses?: string[];
    from?: Date;
    to?: Date;
    tenantId?: string;
    tenantIds?: string[];
    creditId?: string;
    idempotencyKey?: string;
  } | string): Promise<Commission[]> {
    let commissions = Array.from(this.commissions.values()).sort(
      (a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime()
    );

    if (!filtersOrBrokerId) return commissions;

    const filters = typeof filtersOrBrokerId === "string" ? { brokerId: filtersOrBrokerId } : filtersOrBrokerId;

    if (filters.creditId) {
      commissions = commissions.filter(c => c.creditId === filters.creditId);
    }
    if (filters.tenantId) {
      commissions = commissions.filter(c => c.tenantId === filters.tenantId);
    }
    if (filters.tenantIds && filters.tenantIds.length > 0) {
      commissions = commissions.filter(c => c.tenantId && filters.tenantIds!.includes(c.tenantId));
    }
    if (filters.idempotencyKey) {
      commissions = commissions.filter(c => c.idempotencyKey === filters.idempotencyKey);
    }
    if (filters.brokerId) {
      commissions = commissions.filter(c => c.brokerId === filters.brokerId);
    } else if (filters.masterBrokerId) {
      if (filters.includeNetwork) {
        const networkBrokers = await this.getUsersByMasterBroker(filters.masterBrokerId);
        const brokerIds = [...networkBrokers.map(b => b.id), filters.masterBrokerId];
        commissions = commissions.filter(c => c.masterBrokerId === filters.masterBrokerId || brokerIds.includes(c.brokerId));
      } else {
        commissions = commissions.filter(c => c.masterBrokerId === filters.masterBrokerId || c.brokerId === filters.masterBrokerId);
      }
    }
    if (filters.status) {
      commissions = commissions.filter(c => c.status === filters.status);
    }
    if (filters.statuses && filters.statuses.length > 0) {
      commissions = commissions.filter(c => filters.statuses!.includes(c.status));
    }
    if (filters.from) {
      commissions = commissions.filter(c => c.createdAt && new Date(c.createdAt) >= filters.from!);
    }
    if (filters.to) {
      commissions = commissions.filter(c => c.createdAt && new Date(c.createdAt) <= filters.to!);
    }

    return commissions;
  }

  async createCommission(commissionData: InsertCommission): Promise<Commission> {
    const id = randomUUID();
    const now = new Date();
    const commission: Commission = {
      ...commissionData,
      id,
      tenantId: commissionData.tenantId ?? null,
      masterBrokerId: commissionData.masterBrokerId ?? null,
      commissionType: commissionData.commissionType ?? null,
      brokerShare: commissionData.brokerShare ?? null,
      masterBrokerShare: commissionData.masterBrokerShare ?? null,
      appShare: commissionData.appShare ?? null,
      frozenAmount: commissionData.frozenAmount ?? null,
      status: commissionData.status || "generated",
      approvedAt: commissionData.approvedAt ?? null,
      approvedBy: commissionData.approvedBy ?? null,
      paidAt: commissionData.paidAt ?? null,
      paidBy: commissionData.paidBy ?? null,
      paymentMethod: commissionData.paymentMethod ?? null,
      clabe: commissionData.clabe ?? null,
      bankName: commissionData.bankName ?? null,
      accountHolder: commissionData.accountHolder ?? null,
      idempotencyKey: commissionData.idempotencyKey ?? null,
      trackingKey: commissionData.trackingKey ?? null,
      providerResponse: commissionData.providerResponse ?? {},
      notes: commissionData.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.commissions.set(id, commission);
    return commission;
  }

  async updateCommission(id: string, commissionData: Partial<Commission>): Promise<Commission | undefined> {
    const existing = this.commissions.get(id);
    if (!existing) return undefined;

    const updated: Commission = {
      ...existing,
      ...commissionData,
      updatedAt: new Date(),
    };
    this.commissions.set(id, updated);
    return updated;
  }

  async transitionCommissionStatus(
    id: string,
    fromStatuses: string[],
    toStatus: string,
    additionalUpdates?: Partial<Commission>
  ): Promise<Commission | null> {
    const existing = this.commissions.get(id);
    if (!existing) return null;
    if (!fromStatuses.includes(existing.status)) return null;

    const updated: Commission = {
      ...existing,
      ...additionalUpdates,
      status: toStatus as any,
      updatedAt: new Date(),
    };
    this.commissions.set(id, updated);
    return updated;
  }

  async createCommissionAuditLog(logData: InsertCommissionAuditLog): Promise<CommissionAuditLog> {
    const id = randomUUID();
    const log: CommissionAuditLog = {
      ...logData,
      id,
      performedBy: logData.performedBy ?? null,
      previousStatus: logData.previousStatus ?? null,
      newStatus: logData.newStatus ?? null,
      details: logData.details || {},
      createdAt: new Date(),
    };
    this.commissionAuditLogs.set(id, log);
    return log;
  }

  async getCommissionAuditLogs(commissionId: string): Promise<CommissionAuditLog[]> {
    return Array.from(this.commissionAuditLogs.values())
      .filter(l => l.commissionId === commissionId)
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
  }

  // Notification operations
  async getNotifications(userId: string): Promise<Notification[]> {
    return Array.from(this.notifications.values())
      .filter(n => n.userId === userId)
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
  }

  async createNotification(notificationData: NotificationInput): Promise<Notification> {
    const id = randomUUID();
    const notification: Notification = {
      ...notificationData,
      id,
      data: notificationData.data || {},
      isRead: notificationData.isRead ?? false,
      priority: notificationData.priority || "normal",
      createdAt: new Date(),
    };
    this.notifications.set(id, notification);
    return notification;
  }

  async markNotificationAsRead(id: string, userId: string): Promise<boolean> {
    const notification = this.notifications.get(id);
    if (!notification || notification.userId !== userId) return false;

    notification.isRead = true;
    this.notifications.set(id, notification);
    return true;
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    return Array.from(this.notifications.values())
      .filter(n => n.userId === userId && !n.isRead).length;
  }

  // Document operations
  async getDocuments(filters?: { clientId?: string; creditId?: string; brokerId?: string; tenantId?: string; tenantIds?: string[] }): Promise<Document[]> {
    let documents = Array.from(this.documents.values());
    
    if (filters?.tenantIds && filters.tenantIds.length > 0) {
      documents = documents.filter(d => d.tenantId && filters.tenantIds!.includes(d.tenantId));
    } else if (filters?.tenantId) {
      documents = documents.filter(d => d.tenantId === filters.tenantId);
    }

    if (filters?.clientId) {
      documents = documents.filter(d => d.clientId === filters.clientId);
    }
    if (filters?.creditId) {
      documents = documents.filter(d => d.creditId === filters.creditId);
    }
    if (filters?.brokerId) {
      documents = documents.filter(d => d.brokerId === filters.brokerId);
    }
    
    return documents.sort((a, b) => new Date(b.uploadedAt!).getTime() - new Date(a.uploadedAt!).getTime());
  }

  async getDocument(id: string): Promise<Document | undefined> {
    return this.documents.get(id);
  }

  async createDocument(documentData: InsertDocument): Promise<Document> {
    const id = randomUUID();
    const document: Document = {
      ...documentData,
      id,
      tenantId: documentData.tenantId ?? null,
      uploadedBy: documentData.uploadedBy ?? null,
      clientId: documentData.clientId ?? null,
      creditId: documentData.creditId ?? null,
      brokerId: documentData.brokerId ?? null,
      fileSize: documentData.fileSize ?? null,
      mimeType: documentData.mimeType ?? null,
      expiresAt: documentData.expiresAt ?? null,
      extractedData: documentData.extractedData || {},
      isValid: documentData.isValid ?? true,
      uploadedAt: new Date(),
    };
    this.documents.set(id, document);
    return document;
  }

  async updateDocument(id: string, documentData: Partial<InsertDocument>): Promise<Document | undefined> {
    const existing = this.documents.get(id);
    if (!existing) return undefined;

    const updated = {
      ...existing,
      ...documentData,
    };
    this.documents.set(id, updated);
    return updated;
  }

  async deleteDocument(id: string): Promise<boolean> {
    return this.documents.delete(id);
  }

  // Tenant operations
  async getTenants(): Promise<Tenant[]> {
    return Array.from(this.tenants.values())
      .sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return aTime - bTime;
      });
  }

  async getTenant(id: string): Promise<Tenant | undefined> {
    return this.tenants.get(id);
  }

  async getTenantBySlug(slug: string): Promise<Tenant | undefined> {
    return Array.from(this.tenants.values()).find(t => t.slug === slug);
  }

  async createTenant(tenantData: InsertTenant): Promise<Tenant> {
    // Check slug uniqueness
    const existingTenant = await this.getTenantBySlug(tenantData.slug);
    if (existingTenant) {
      throw new Error(`Tenant with slug '${tenantData.slug}' already exists`);
    }
    
    const id = randomUUID();
    const tenant: Tenant = {
      ...tenantData,
      id,
      parentTenantId: tenantData.parentTenantId ?? null,
      settings: tenantData.settings || {},
      isActive: tenantData.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenants.set(id, tenant);
    return tenant;
  }

  async updateTenant(id: string, tenantData: Partial<InsertTenant>): Promise<Tenant | undefined> {
    const existing = this.tenants.get(id);
    if (!existing) return undefined;

    // Check slug uniqueness if slug is being updated
    if (tenantData.slug && tenantData.slug !== existing.slug) {
      const existingWithSlug = await this.getTenantBySlug(tenantData.slug);
      if (existingWithSlug && existingWithSlug.id !== id) {
        throw new Error(`Tenant with slug '${tenantData.slug}' already exists`);
      }
    }

    const updated = {
      ...existing,
      ...tenantData,
      updatedAt: new Date(),
    };
    this.tenants.set(id, updated);
    return updated;
  }

  async deleteTenant(id: string): Promise<boolean> {
    return this.tenants.delete(id);
  }

  async getTenantsByParent(parentTenantId: string): Promise<Tenant[]> {
    return Array.from(this.tenants.values())
      .filter(t => t.parentTenantId === parentTenantId)
      .sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return aTime - bTime;
      });
  }

  // Tenant Member operations
  async getTenantMembers(tenantId?: string): Promise<TenantMember[]> {
    let members = Array.from(this.tenantMembers.values());
    
    if (tenantId) {
      members = members.filter(m => m.tenantId === tenantId);
    }
    
    return members.sort((a, b) => {
      const aTime = a.joinedAt ? new Date(a.joinedAt).getTime() : 0;
      const bTime = b.joinedAt ? new Date(b.joinedAt).getTime() : 0;
      return aTime - bTime;
    });
  }

  async getTenantMember(id: string): Promise<TenantMember | undefined> {
    return this.tenantMembers.get(id);
  }

  async createTenantMember(tenantMemberData: InsertTenantMember): Promise<TenantMember> {
    // 1. Verify tenant exists
    const tenant = await this.getTenant(tenantMemberData.tenantId);
    if (!tenant) {
      throw new Error(`Tenant '${tenantMemberData.tenantId}' does not exist`);
    }

    // 2. Verify user exists
    const user = await this.getUser(tenantMemberData.userId);
    if (!user) {
      throw new Error(`User '${tenantMemberData.userId}' does not exist`);
    }

    // 3. Prevent duplicate membership
    const existingMembership = await this.getUserTenantMembership(tenantMemberData.userId, tenantMemberData.tenantId);
    if (existingMembership) {
      throw new Error(`User '${tenantMemberData.userId}' is already a member of tenant '${tenantMemberData.tenantId}'`);
    }

    const id = randomUUID();
    const tenantMember: TenantMember = {
      ...tenantMemberData,
      id,
      isActive: tenantMemberData.isActive ?? true,
      joinedAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenantMembers.set(id, tenantMember);
    return tenantMember;
  }

  async updateTenantMember(id: string, tenantMemberData: Partial<InsertTenantMember>): Promise<TenantMember | undefined> {
    const existing = this.tenantMembers.get(id);
    if (!existing) return undefined;

    const updated = {
      ...existing,
      ...tenantMemberData,
      updatedAt: new Date(),
    };
    this.tenantMembers.set(id, updated);
    return updated;
  }

  async deleteTenantMember(id: string): Promise<boolean> {
    return this.tenantMembers.delete(id);
  }

  async getTenantMembersByUser(userId: string): Promise<TenantMember[]> {
    return Array.from(this.tenantMembers.values())
      .filter(m => m.userId === userId)
      .sort((a, b) => {
        const aTime = a.joinedAt ? new Date(a.joinedAt).getTime() : 0;
        const bTime = b.joinedAt ? new Date(b.joinedAt).getTime() : 0;
        return aTime - bTime;
      });
  }

  async getUserTenantMembership(userId: string, tenantId: string): Promise<TenantMember | undefined> {
    return Array.from(this.tenantMembers.values())
      .find(m => m.userId === userId && m.tenantId === tenantId);
  }

  async getTenantMembersWithUsers(tenantId: string): Promise<TenantMemberWithUser[]> {
    const members = Array.from(this.tenantMembers.values())
      .filter(m => m.tenantId === tenantId);

    const result: TenantMemberWithUser[] = [];
    for (const m of members) {
      const u = this.users.get(m.userId);
      result.push({
        id: m.id,
        tenantId: m.tenantId,
        userId: m.userId,
        role: m.role as TenantMemberRole,
        isActive: m.isActive,
        joinedAt: m.joinedAt,
        updatedAt: m.updatedAt,
        user: {
          id: u ? u.id : m.userId,
          email: u?.email ?? null,
          firstName: u?.firstName ?? null,
          lastName: u?.lastName ?? null,
          role: u?.role ?? "broker",
          customRoleTitle: u?.customRoleTitle ?? null,
          permissions: u?.permissions ?? {},
          isActive: u?.isActive ?? null,
          profileImageUrl: u?.profileImageUrl ?? null,
          updatedAt: u?.updatedAt ?? null,
        },
      });
    }

    return result.sort((a, b) => {
      const aTime = a.joinedAt ? new Date(a.joinedAt).getTime() : 0;
      const bTime = b.joinedAt ? new Date(b.joinedAt).getTime() : 0;
      return aTime - bTime;
    });
  }

  async getTenantMemberWithUser(tenantId: string, memberId: string): Promise<TenantMemberWithUser | undefined> {
    const member = this.tenantMembers.get(memberId);
    if (!member || member.tenantId !== tenantId) return undefined;

    const u = this.users.get(member.userId);
    return {
      id: member.id,
      tenantId: member.tenantId,
      userId: member.userId,
      role: member.role as TenantMemberRole,
      isActive: member.isActive,
      joinedAt: member.joinedAt,
      updatedAt: member.updatedAt,
      user: {
        id: u ? u.id : member.userId,
        email: u?.email ?? null,
        firstName: u?.firstName ?? null,
        lastName: u?.lastName ?? null,
        role: u?.role ?? "broker",
        customRoleTitle: u?.customRoleTitle ?? null,
        permissions: u?.permissions ?? {},
        isActive: u?.isActive ?? null,
        profileImageUrl: u?.profileImageUrl ?? null,
        updatedAt: u?.updatedAt ?? null,
      },
    };
  }

  async createTenantMemberWithUser(params: {
    tenantId: string;
    email: string;
    firstName: string;
    lastName: string;
    internalRole: TenantMemberRole;
    userRole: string;
    canOriginate?: boolean;
    masterBrokerId?: string | null;
    customRoleTitle?: string | null;
    permissions?: unknown;
    password?: string | null;
    authMethod?: string;
    resetToken?: string | null;
    resetTokenExpiry?: Date | null;
  }): Promise<{ user: User; member: TenantMember }> {
    const tenant = this.tenants.get(params.tenantId);
    if (!tenant) {
      throw new Error(`Tenant '${params.tenantId}' does not exist`);
    }

    let existingUser = await this.getUserByEmail(params.email);
    let user: User;

    if (existingUser) {
      const existingMembership = await this.getUserTenantMembership(existingUser.id, params.tenantId);
      if (existingMembership) {
        throw new Error(`El usuario con email '${params.email}' ya es miembro de esta organización`);
      }
      user = existingUser;
    } else {
      const userId = randomUUID();
      user = {
        id: userId,
        email: params.email,
        firstName: params.firstName,
        lastName: params.lastName,
        role: params.userRole,
        customRoleTitle: params.customRoleTitle || null,
        permissions: params.permissions || {},
        password: params.password || null,
        authMethod: params.authMethod || "local",
        resetToken: params.resetToken || null,
        resetTokenExpiry: params.resetTokenExpiry || null,
        masterBrokerId: params.masterBrokerId ?? null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as User;
      this.users.set(userId, user);
    }

    const memberId = randomUUID();
    const member: TenantMember = {
      id: memberId,
      tenantId: params.tenantId,
      userId: user.id,
      role: params.internalRole,
          canOriginate: params.internalRole === 'owner' || params.canOriginate === true,
      isActive: true,
      joinedAt: new Date(),
      updatedAt: new Date(),
    };
    this.tenantMembers.set(memberId, member);

    return { user, member };
  }

  async countActiveOwners(tenantId: string): Promise<number> {
    return Array.from(this.tenantMembers.values())
      .filter(m => m.tenantId === tenantId && m.role === "owner" && m.isActive)
      .length;
  }

  async deactivateTenantMember(tenantId: string, memberId: string): Promise<{ member: TenantMember; userDeactivatedGlobally: boolean }> {
    const member = this.tenantMembers.get(memberId);
    if (!member || member.tenantId !== tenantId) {
      throw new Error("Membresía no encontrada");
    }

    if (member.role === "owner" && member.isActive) {
      const activeOwners = await this.countActiveOwners(tenantId);
      if (activeOwners <= 1) {
        throw new Error("No se puede desactivar al último propietario activo de la organización");
      }
    }

    member.isActive = false;
    member.updatedAt = new Date();
    this.tenantMembers.set(memberId, member);

    // Membresía en tenant no debe alterar automáticamente el estado global del usuario
    return { member, userDeactivatedGlobally: false };
  }

  async activateTenantMember(tenantId: string, memberId: string): Promise<{ member: TenantMember }> {
    const member = this.tenantMembers.get(memberId);
    if (!member || member.tenantId !== tenantId) {
      throw new Error("Membresía no encontrada");
    }

    member.isActive = true;
    member.updatedAt = new Date();
    this.tenantMembers.set(memberId, member);

    // Membresía en tenant no debe alterar automáticamente el estado global del usuario
    return { member };
  }

  // Product Variables operations
  async getProductVariables(): Promise<ProductVariable[]> {
    return Array.from(this.productVariables.values())
      .sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return aTime - bTime;
      });
  }

  async getProductVariable(id: string): Promise<ProductVariable | undefined> {
    return this.productVariables.get(id);
  }

  async getProductVariableByName(name: string): Promise<ProductVariable | undefined> {
    return Array.from(this.productVariables.values())
      .find(v => v.name === name);
  }

  async createProductVariable(variableData: InsertProductVariable): Promise<ProductVariable> {
    const id = randomUUID();
    const productVariable: ProductVariable = {
      ...variableData,
      id,
      description: variableData.description ?? null,
      category: variableData.category ?? null,
      configuration: variableData.configuration ?? {},
      isActive: variableData.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productVariables.set(id, productVariable);
    return productVariable;
  }

  async updateProductVariable(id: string, variableData: Partial<InsertProductVariable>): Promise<ProductVariable | undefined> {
    const existing = this.productVariables.get(id);
    if (!existing) return undefined;

    const updated: ProductVariable = {
      ...existing,
      ...variableData,
      updatedAt: new Date(),
    };
    this.productVariables.set(id, updated);
    return updated;
  }

  async deleteProductVariable(id: string): Promise<boolean> {
    return this.productVariables.delete(id);
  }

  // Product Templates operations
  async getProductTemplates(): Promise<ProductTemplate[]> {
    return Array.from(this.productTemplates.values())
      .sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return aTime - bTime;
      });
  }

  async getProductTemplate(id: string): Promise<ProductTemplate | undefined> {
    return this.productTemplates.get(id);
  }

  async createProductTemplate(templateData: InsertProductTemplate): Promise<ProductTemplate> {
    const id = randomUUID();
    const productTemplate: ProductTemplate = {
      ...templateData,
      id,
      description: templateData.description ?? null,
      category: templateData.category ?? null,
      availableVariables: templateData.availableVariables ?? {},
      baseConfiguration: templateData.baseConfiguration ?? {},
      isActive: templateData.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productTemplates.set(id, productTemplate);
    return productTemplate;
  }

  async updateProductTemplate(id: string, templateData: Partial<InsertProductTemplate>): Promise<ProductTemplate | undefined> {
    const existing = this.productTemplates.get(id);
    if (!existing) return undefined;

    const updated: ProductTemplate = {
      ...existing,
      ...templateData,
      updatedAt: new Date(),
    };
    this.productTemplates.set(id, updated);
    return updated;
  }

  async deleteProductTemplate(id: string): Promise<boolean> {
    return this.productTemplates.delete(id);
  }

  // Institution Products operations
  async getInstitutionProducts(institutionId?: string): Promise<InstitutionProductWithTemplate[]> {
    let products = Array.from(this.institutionProducts.values());
    
    if (institutionId) {
      products = products.filter(p => p.institutionId === institutionId);
    }
    
    // Join with template data
    const productsWithTemplate: InstitutionProductWithTemplate[] = products.map(product => {
      const template = this.productTemplates.get(product.templateId);
      return {
        ...product,
        template: template ? {
          id: template.id,
          name: template.name,
          description: template.description,
          category: template.category,
          targetProfiles: template.targetProfiles || [],
          availableVariables: template.availableVariables,
          baseConfiguration: template.baseConfiguration,
          isActive: template.isActive,
        } : null,
      };
    });
    
    return productsWithTemplate.sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return aTime - bTime;
    });
  }

  async getInstitutionProduct(id: string): Promise<InstitutionProduct | undefined> {
    return this.institutionProducts.get(id);
  }

  async getInstitutionProductsByTemplate(templateId: string): Promise<InstitutionProduct[]> {
    return Array.from(this.institutionProducts.values())
      .filter(p => p.templateId === templateId)
      .sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return aTime - bTime;
      });
  }

  async createInstitutionProduct(
    productData: InsertInstitutionProduct,
    initialVersion?: Partial<InsertInstitutionProductVersion>
  ): Promise<InstitutionProduct> {
    const id = (productData as any).id ?? randomUUID();
    const now = new Date();
    const institutionProduct: InstitutionProduct = {
      ...productData,
      id,
      name: (productData as any).name ?? productData.customName ?? null,
      customName: productData.customName ?? (productData as any).name ?? null,
      productType: productData.productType ?? null,
      slug: productData.slug ?? null,
      description: productData.description ?? null,
      configuration: productData.configuration ?? {},
      targetProfiles: productData.targetProfiles ?? null,
      activeVariables: productData.activeVariables ?? {},
      status: "draft", // Forzado a draft desde el servidor; solo el flujo validado de publicación puede establecer published
      currentVersionNumber: productData.currentVersionNumber ?? 1,
      isActive: productData.isActive ?? true,
      createdBy: productData.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
      institutionProductId: id,
    };
    try {
      this.institutionProducts.set(id, institutionProduct);

      if (initialVersion) {
        const versionId = randomUUID();
        const conditions = initialVersion.conditions ?? {};
        const requirements = initialVersion.requirements ?? {};
        const variablesConfig = initialVersion.variablesConfiguration ?? {};
        const requiredDocuments = Array.isArray(initialVersion.requiredDocuments) ? initialVersion.requiredDocuments : [];
        const versionHash = computeInstitutionProductVersionHash({
          institutionProductId: id,
          versionNumber: 1,
          conditions,
          requirements,
          requiredDocuments,
          variablesConfiguration: variablesConfig,
        });

        const newVersion: InstitutionProductVersion = {
          id: versionId,
          institutionProductId: id,
          offerId: id,
          versionNumber: 1,
          status: "draft", // Forzado a draft desde el servidor
          effectiveFrom: null,
          effectiveTo: null,
          conditions,
          requirements,
          requiredDocuments,
          variablesConfiguration: variablesConfig,
          changeReason: initialVersion.changeReason ?? "Versión inicial en borrador",
          versionHash,
          publishedAt: null,
          publishedBy: null,
          createdBy: initialVersion.createdBy ?? productData.createdBy ?? null,
          createdAt: now,
          updatedAt: now,
        };
        this.institutionProductVersions.set(versionId, newVersion);
      }

      return institutionProduct;
    } catch (err) {
      this.institutionProducts.delete(id);
      throw err;
    }
  }

  async updateInstitutionProduct(id: string, productData: Partial<InsertInstitutionProduct>): Promise<InstitutionProduct | undefined> {
    const existing = this.institutionProducts.get(id);
    if (!existing) return undefined;

    // 1. Prohibir cambiar el estado directamente a 'published' saltándose el versionado y gate de calidad
    if (productData.status === 'published' && existing.status !== 'published') {
      throw new Error("No se puede cambiar el estado a 'published' directamente; utilice el flujo de publicación de versiones con validación de condiciones mínimas.");
    }

    // 2. Si la oferta ya tiene versiones publicadas o está publicada, impedir alterar directamente condiciones comerciales
    const hasPublishedVersion = Array.from(this.institutionProductVersions.values())
      .some(v => (v.institutionProductId === id || v.offerId === id) && (v.status === 'published' || v.status === 'superseded' || v.status === 'active'));

    const isPublished = existing.status === 'published' || hasPublishedVersion;
    if (isPublished) {
      const touchesConditions = productData.configuration !== undefined ||
        productData.targetProfiles !== undefined ||
        productData.activeVariables !== undefined;
      if (touchesConditions) {
        throw new Error("No se pueden modificar directamente las condiciones de una oferta publicada; cree una nueva versión en borrador para modificar condiciones.");
      }
    }

    const updated: InstitutionProduct = {
      ...existing,
      ...productData,
      name: (productData as any).name ?? existing.name,
      customName: productData.customName ?? (productData as any).name ?? existing.customName,
      updatedAt: new Date(),
    };
    this.institutionProducts.set(id, updated);
    return updated;
  }

  async deleteInstitutionProduct(id: string): Promise<boolean> {
    // Protección ante eliminación destructiva: impedir eliminar si tiene versiones publicadas o superseded
    for (const v of this.institutionProductVersions.values()) {
      if ((v.institutionProductId === id || v.offerId === id) && (v.status === "published" || v.status === "superseded" || v.status === "active")) {
        throw new Error("No se puede eliminar una oferta con historial de versiones publicado o utilizado en solicitudes.");
      }
    }
    // Eliminar versiones en borrador asociadas
    for (const [vId, v] of this.institutionProductVersions.entries()) {
      if (v.institutionProductId === id || v.offerId === id) {
        this.institutionProductVersions.delete(vId);
      }
    }
    return this.institutionProducts.delete(id);
  }

  // ===== CANONICAL INSTITUTION PRODUCT VERSIONS (Bloque A1.1) =====
  async getInstitutionProductVersions(productId: string): Promise<InstitutionProductVersion[]> {
    return Array.from(this.institutionProductVersions.values())
      .filter(v => v.institutionProductId === productId || v.offerId === productId)
      .sort((a, b) => b.versionNumber - a.versionNumber);
  }

  async getInstitutionProductVersion(id: string): Promise<InstitutionProductVersion | undefined> {
    return this.institutionProductVersions.get(id);
  }

  async getActiveInstitutionProductVersion(productId: string): Promise<InstitutionProductVersion | undefined> {
    return Array.from(this.institutionProductVersions.values())
      .find(v => (v.institutionProductId === productId || v.offerId === productId) && (v.status === "published" || v.status === "active"));
  }

  async createInstitutionProductDraftVersion(
    productId: string,
    versionData: Partial<InsertInstitutionProductVersion> & { changeReason?: string }
  ): Promise<InstitutionProductVersion> {
    const product = this.institutionProducts.get(productId);
    if (!product) {
      throw new Error(`Oferta/Producto con ID ${productId} no encontrado`);
    }

    const versions = await this.getInstitutionProductVersions(productId);
    const maxVer = versions.reduce((max, v) => Math.max(max, v.versionNumber), 0);
    const nextVersionNumber = maxVer + 1;
    const now = new Date();
    const versionId = randomUUID();

    const conditions = versionData.conditions ?? {};
    const requirements = versionData.requirements ?? {};
    const variablesConfig = versionData.variablesConfiguration ?? {};
    const requiredDocuments = Array.isArray(versionData.requiredDocuments) ? versionData.requiredDocuments : [];
    const versionHash = computeInstitutionProductVersionHash({
      institutionProductId: productId,
      versionNumber: nextVersionNumber,
      conditions,
      requirements,
      requiredDocuments,
      variablesConfiguration: variablesConfig,
    });

    const newVersion: InstitutionProductVersion = {
      id: versionId,
      institutionProductId: productId,
      offerId: productId,
      versionNumber: nextVersionNumber,
      status: "draft",
      effectiveFrom: null,
      effectiveTo: null,
      conditions,
      requirements,
      requiredDocuments,
      variablesConfiguration: variablesConfig,
      changeReason: versionData.changeReason ?? `Borrador para versión ${nextVersionNumber}`,
      versionHash,
      publishedAt: null,
      publishedBy: null,
      createdBy: versionData.createdBy ?? product.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    };

    this.institutionProductVersions.set(versionId, newVersion);
    return newVersion;
  }

  async publishInstitutionProductVersion(
    productId: string,
    versionId: string,
    options?: { publishedBy?: string; changeReason?: string; expectedVersionHash?: string }
  ): Promise<InstitutionProductVersion> {
    const product = this.institutionProducts.get(productId);
    if (!product) {
      throw new Error(`Oferta/Producto con ID ${productId} no encontrado`);
    }

    const version = this.institutionProductVersions.get(versionId);
    if (!version || (version.institutionProductId !== productId && version.offerId !== productId)) {
      throw new Error(`Versión ${versionId} no encontrada para la oferta ${productId}`);
    }

    if (version.status !== "draft") {
      throw new Error(`Solo se pueden publicar versiones en borrador (estado actual: ${version.status})`);
    }

    // Validación de condiciones mínimas obligatorias antes de publicar
    if (options?.expectedVersionHash && options.expectedVersionHash !== version.versionHash) {
      throw new Error("OFFER_DRAFT_CHANGED: El borrador cambió. Revisa de nuevo antes de publicar.");
    }

    const validation = validateMinimumPublishConditions({
      conditions: version.conditions,
      requirements: version.requirements,
      requiredDocuments: version.requiredDocuments ?? [],
      changeReason: options?.changeReason || version.changeReason,
      productType: product.productType,
    });

    if (!validation.isValid) {
      throw new Error(`Condiciones mínimas de publicación no cumplidas: ${validation.errors.join("; ")}`);
    }

    const now = new Date();

    const priorVersion = Array.from(this.institutionProductVersions.values())
      .filter(v => (v.institutionProductId === productId || v.offerId === productId) &&
        (v.status === "published" || v.status === "active"))
      .sort((a, b) => b.versionNumber - a.versionNumber)[0] || null;
    const economicDocument = buildOfferCommissionDocument(priorVersion, version);
    if (economicDocument) {
      const existing = this.legalDocumentVersions.get(economicDocument.id);
      if (existing && (existing.contentSha256 !== economicDocument.contentSha256 ||
          existing.content !== economicDocument.content)) {
        throw new Error("OFFER_COMMISSION_DOCUMENT_HASH_CONFLICT");
      }
      if (!existing) {
        await this.createLegalDocumentVersion({ ...economicDocument, effectiveAt: now });
      }
    }

    // 1. Desactivar versión publicada previa marcándola como 'superseded'
    for (const [vId, v] of this.institutionProductVersions.entries()) {
      if ((v.institutionProductId === productId || v.offerId === productId) && (v.status === "published" || v.status === "active")) {
        this.institutionProductVersions.set(vId, {
          ...v,
          status: "superseded",
          effectiveTo: now,
          updatedAt: now,
        });
      }
    }

    // 2. Publicar la nueva versión (máximo una vigente)
    const publishedVersion: InstitutionProductVersion = {
      ...version,
      status: "published",
      effectiveFrom: now,
      effectiveTo: null,
      publishedAt: now,
      publishedBy: options?.publishedBy ?? null,
      changeReason: options?.changeReason || version.changeReason,
      updatedAt: now,
    };
    this.institutionProductVersions.set(versionId, publishedVersion);

    // 3. Actualizar la oferta padre con metadatos de la NUEVA version, no durante el draft.
    const futureMeta = (version.variablesConfiguration as any)?.futureMetadata;
    this.institutionProducts.set(productId, {
      ...product,
      name: futureMeta?.name || product.name,
      customName: futureMeta?.customName || product.customName,
      description: futureMeta?.description !== undefined ? futureMeta.description : product.description,
      productType: futureMeta?.productType || product.productType,
      status: "published",
      currentVersionNumber: version.versionNumber,
      configuration: (version.conditions as Record<string, any>) || product.configuration,
      targetProfiles: (version.requirements as any)?.targetProfiles || product.targetProfiles,
      updatedAt: now,
    });

    return publishedVersion;
  }

  async updateInstitutionProductDraftAndParent(
    productId: string,
    versionId: string,
    versionData: Partial<InsertInstitutionProductVersion>,
    productData?: Partial<InsertInstitutionProduct>
  ): Promise<{ product: InstitutionProduct; version: InstitutionProductVersion }> {
    const version = this.institutionProductVersions.get(versionId);
    if (!version || (version.institutionProductId !== productId && version.offerId !== productId)) {
      throw new Error(`Versión ${versionId} no encontrada para la oferta ${productId}`);
    }

    if (version.status !== "draft") {
      throw new Error(`No se puede modificar una versión con estado '${version.status}'. Solo las versiones en borrador pueden ser modificadas.`);
    }

    // Validar coherencia de parámetros capturados (si se capturaron)
    const validation = validateOfferVersionParameters(versionData);
    if (!validation.isValid) {
      throw new Error(`Inconsistencia en los datos capturados: ${validation.errors.join("; ")}`);
    }

    const conditions = versionData.conditions !== undefined ? versionData.conditions : version.conditions;
    const requirements = versionData.requirements !== undefined ? versionData.requirements : version.requirements;
    const variablesConfig = versionData.variablesConfiguration !== undefined ? versionData.variablesConfiguration : version.variablesConfiguration;
    const requiredDocuments = versionData.requiredDocuments !== undefined
      ? (Array.isArray(versionData.requiredDocuments) ? versionData.requiredDocuments : [])
      : version.requiredDocuments;

    const versionHash = computeInstitutionProductVersionHash({
      institutionProductId: productId,
      versionNumber: version.versionNumber,
      conditions,
      requirements,
      requiredDocuments,
      variablesConfiguration: variablesConfig,
    });

    const updatedVersion: InstitutionProductVersion = {
      ...version,
      conditions,
      requirements,
      requiredDocuments,
      variablesConfiguration: variablesConfig,
      changeReason: versionData.changeReason !== undefined ? versionData.changeReason : version.changeReason,
      versionHash,
      updatedAt: new Date(),
    };

    let updatedProduct: any = this.institutionProducts.get(productId);
    if (updatedProduct && productData) {
      // B3.1: Aislamiento total - si el producto ya está publicado, no sobreescribir configuration comercial con la de un borrador
      const finalProductData = updatedProduct.status === "published"
        ? {
            ...productData,
            configuration: updatedProduct.configuration,
            targetProfiles: updatedProduct.targetProfiles,
          }
        : productData;

      updatedProduct = {
        ...updatedProduct,
        ...finalProductData,
        updatedAt: new Date(),
      };
      this.institutionProducts.set(productId, updatedProduct);
    }

    this.institutionProductVersions.set(versionId, updatedVersion);
    return {
      product: updatedProduct,
      version: updatedVersion,
    };
  }

  async updateInstitutionProductDraftVersion(
    productId: string,
    versionId: string,
    versionData: Partial<InsertInstitutionProductVersion>
  ): Promise<InstitutionProductVersion> {
    const res = await this.updateInstitutionProductDraftAndParent(productId, versionId, versionData);
    return res.version;
  }

  async deleteInstitutionProductVersion(id: string): Promise<boolean> {
    const version = this.institutionProductVersions.get(id);
    if (!version) return false;

    // Impedir eliminación destructiva de versiones publicadas o históricas
    if (version.status === "published" || version.status === "superseded" || version.status === "active") {
      throw new Error("No se puede eliminar una versión publicada o histórica (superseded). La integridad del historial es obligatoria.");
    }

    return this.institutionProductVersions.delete(id);
  }

  // ===== FINANCIAL INSTITUTION OFFERS ALIASES (Retrocompatibilidad total Bloque A1) =====
  async getOffers(options?: { institutionId?: string; productType?: string; status?: string; isActive?: boolean }): Promise<FinancialInstitutionOffer[]> {
    let offers = Array.from(this.institutionProducts.values()).map(o => ({
      ...o,
      name: o.name ?? o.customName ?? "",
      institutionProductId: o.id,
    }));
    if (options?.institutionId) {
      offers = offers.filter(o => o.institutionId === options.institutionId);
    }
    if (options?.productType) {
      offers = offers.filter(o => o.productType === options.productType);
    }
    if (options?.status) {
      offers = offers.filter(o => o.status === options.status);
    }
    if (options?.isActive !== undefined) {
      offers = offers.filter(o => o.isActive === options.isActive);
    }
    return offers;
  }

  async getOffer(id: string): Promise<FinancialInstitutionOffer | undefined> {
    const p = this.institutionProducts.get(id);
    if (!p) return undefined;
    return {
      ...p,
      name: p.name ?? p.customName ?? "",
      institutionProductId: p.id,
    };
  }

  async getOffersByInstitution(institutionId: string, options?: { includeInactive?: boolean }): Promise<FinancialInstitutionOffer[]> {
    let offers = Array.from(this.institutionProducts.values())
      .filter(o => o.institutionId === institutionId)
      .map(o => ({ ...o, name: o.name ?? o.customName ?? "", institutionProductId: o.id }));
    if (!options?.includeInactive) {
      offers = offers.filter(o => o.isActive);
    }
    return offers;
  }

  async getOffersByProductType(institutionId: string, productType: string): Promise<FinancialInstitutionOffer[]> {
    return Array.from(this.institutionProducts.values())
      .filter(o => o.institutionId === institutionId && o.productType === productType && o.isActive)
      .map(o => ({ ...o, name: o.name ?? o.customName ?? "", institutionProductId: o.id }));
  }

  async createOffer(
    offerData: InsertFinancialInstitutionOffer & { name?: string },
    initialVersion?: Partial<InsertFinancialInstitutionOfferVersion>
  ): Promise<{ offer: FinancialInstitutionOffer; version: FinancialInstitutionOfferVersion }> {
    const offerId = (offerData as any).id ?? randomUUID();
    const offerName = offerData.name ?? offerData.customName ?? "Oferta Comercial";

    const product = await this.createInstitutionProduct({
      ...offerData,
      id: offerId,
      name: offerName,
      customName: offerName,
      status: "draft",
    } as any);

    // Crear versión inicial en borrador
    const version = await this.createInstitutionProductDraftVersion(offerId, {
      ...initialVersion,
      status: "draft",
      changeReason: initialVersion?.changeReason ?? "Versión inicial en borrador",
    });

    return {
      offer: { ...product, name: offerName, institutionProductId: offerId, status: "draft" },
      version: { ...version, offerId, status: "draft" },
    };
  }

  async updateOffer(id: string, offerData: Partial<InsertFinancialInstitutionOffer>): Promise<FinancialInstitutionOffer | undefined> {
    return this.updateInstitutionProduct(id, offerData);
  }

  async deleteOffer(id: string): Promise<boolean> {
    return this.deleteInstitutionProduct(id);
  }

  async getOfferVersions(offerId: string): Promise<FinancialInstitutionOfferVersion[]> {
    return this.getInstitutionProductVersions(offerId);
  }

  async getOfferVersion(id: string): Promise<FinancialInstitutionOfferVersion | undefined> {
    return this.getInstitutionProductVersion(id);
  }

  async getActiveOfferVersion(offerId: string): Promise<FinancialInstitutionOfferVersion | undefined> {
    return this.getActiveInstitutionProductVersion(offerId);
  }

  async createOfferVersion(
    offerId: string,
    versionData: Partial<InsertFinancialInstitutionOfferVersion> & { changeReason?: string }
  ): Promise<FinancialInstitutionOfferVersion> {
    return this.createInstitutionProductDraftVersion(offerId, versionData);
  }

  async updateOfferDraftVersion(
    offerId: string,
    versionId: string,
    versionData: Partial<InsertFinancialInstitutionOfferVersion>
  ): Promise<FinancialInstitutionOfferVersion> {
    return this.updateInstitutionProductDraftVersion(offerId, versionId, versionData);
  }

  async updateOfferDraftAndParent(
    offerId: string,
    versionId: string,
    versionData: Partial<InsertFinancialInstitutionOfferVersion>,
    offerData?: Partial<InsertFinancialInstitutionOffer>
  ): Promise<{ offer: FinancialInstitutionOffer; version: FinancialInstitutionOfferVersion }> {
    const res = await this.updateInstitutionProductDraftAndParent(offerId, versionId, versionData, offerData);
    return { offer: res.product, version: res.version };
  }

  async publishOfferVersion(
    offerId: string,
    versionId: string,
    options?: { publishedBy?: string; changeReason?: string; expectedVersionHash?: string }
  ): Promise<FinancialInstitutionOfferVersion> {
    return this.publishInstitutionProductVersion(offerId, versionId, options);
  }

  async deleteOfferVersion(id: string): Promise<boolean> {
    return this.deleteInstitutionProductVersion(id);
  }

  async supersedeOfferVersion(offerId: string, oldVersionNumber: number, supersededAt?: Date): Promise<boolean> {
    const version = Array.from(this.institutionProductVersions.values())
      .find(v => (v.institutionProductId === offerId || v.offerId === offerId) && v.versionNumber === oldVersionNumber);
    if (!version) return false;
    this.institutionProductVersions.set(version.id, {
      ...version,
      status: "superseded",
      effectiveTo: supersededAt ?? new Date(),
    });
    return true;
  }

  // Products operations (simplified - LEGACY)
  async getProducts(institutionId?: string): Promise<Product[]> {
    let products = Array.from(this.products.values());
    
    if (institutionId) {
      products = products.filter(p => p.institutionId === institutionId);
    }
    
    return products.sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return aTime - bTime;
    });
  }

  async getProduct(id: string): Promise<Product | undefined> {
    return this.products.get(id);
  }

  async createProduct(productData: InsertProduct): Promise<Product> {
    const id = randomUUID();
    const product: Product = {
      ...productData,
      id,
      description: productData.description ?? null,
      category: productData.category ?? null,
      availableVariables: productData.availableVariables ?? {},
      configuration: productData.configuration ?? {},
      requirements: productData.requirements ?? {},
      documents: productData.documents ?? [],
      isActive: productData.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.products.set(id, product);
    return product;
  }

  async updateProduct(id: string, productData: Partial<InsertProduct>): Promise<Product | undefined> {
    const existing = this.products.get(id);
    if (!existing) return undefined;

    const updated: Product = {
      ...existing,
      ...productData,
      updatedAt: new Date(),
    };
    this.products.set(id, updated);
    return updated;
  }

  async deleteProduct(id: string): Promise<boolean> {
    return this.products.delete(id);
  }

  // Product Requests operations
  async getProductRequests(filters?: { status?: string; requestedBy?: string }): Promise<ProductRequest[]> {
    let requests = Array.from(this.productRequests.values());
    
    if (filters?.status) {
      requests = requests.filter(r => r.status === filters.status);
    }
    
    if (filters?.requestedBy) {
      requests = requests.filter(r => r.requestedBy === filters.requestedBy);
    }
    
    return requests.sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTime - aTime; // Más recientes primero
    });
  }

  async getProductRequest(id: string): Promise<ProductRequest | undefined> {
    return this.productRequests.get(id);
  }

  async createProductRequest(requestData: InsertProductRequest): Promise<ProductRequest> {
    const id = randomUUID();
    const productRequest: ProductRequest = {
      ...requestData,
      id,
      institutionName: requestData.institutionName ?? null,
      existingInstitutionId: requestData.existingInstitutionId ?? null,
      productDescription: requestData.productDescription ?? null,
      businessJustification: requestData.businessJustification ?? null,
      estimatedVolume: requestData.estimatedVolume ?? null,
      targetMarket: requestData.targetMarket ?? null,
      desiredConfiguration: requestData.desiredConfiguration ?? {},
      status: requestData.status ?? "pending",
      reviewedBy: requestData.reviewedBy ?? null,
      reviewNotes: requestData.reviewNotes ?? null,
      reviewedAt: null, // Este campo se setea automáticamente cuando se revisa
      createdProductId: requestData.createdProductId ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.productRequests.set(id, productRequest);
    return productRequest;
  }

  async updateProductRequest(id: string, requestData: Partial<InsertProductRequest>): Promise<ProductRequest | undefined> {
    const existing = this.productRequests.get(id);
    if (!existing) return undefined;

    const updated: ProductRequest = {
      ...existing,
      ...requestData,
      updatedAt: new Date(),
    };
    this.productRequests.set(id, updated);
    return updated;
  }

  async deleteProductRequest(id: string): Promise<boolean> {
    return this.productRequests.delete(id);
  }

  // Financial Institution Requests operations
  async getFinancialInstitutionRequests(filters?: { status?: string; brokerId?: string }): Promise<FinancialInstitutionRequest[]> {
    let requests = Array.from(this.financialInstitutionRequests.values());
    
    if (filters?.status) {
      requests = requests.filter(r => r.status === filters.status);
    }
    
    if (filters?.brokerId) {
      requests = requests.filter(r => r.brokerId === filters.brokerId);
    }
    
    return requests.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getFinancialInstitutionRequest(id: string): Promise<FinancialInstitutionRequest | undefined> {
    return this.financialInstitutionRequests.get(id);
  }

  async createFinancialInstitutionRequest(requestData: InsertFinancialInstitutionRequest): Promise<FinancialInstitutionRequest> {
    const id = randomUUID();
    const request: FinancialInstitutionRequest = {
      ...requestData,
      id,
      contactName: requestData.contactName ?? null,
      contactEmail: requestData.contactEmail ?? null,
      contactPhone: requestData.contactPhone ?? null,
      status: "pending",
      adminNotes: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.financialInstitutionRequests.set(id, request);
    return request;
  }

  async updateFinancialInstitutionRequest(id: string, requestData: Partial<FinancialInstitutionRequest>): Promise<FinancialInstitutionRequest | undefined> {
    const existing = this.financialInstitutionRequests.get(id);
    if (!existing) return undefined;

    const updated: FinancialInstitutionRequest = {
      ...existing,
      ...requestData,
      updatedAt: new Date(),
      // Update reviewedAt when status changes to approved/rejected
      reviewedAt: (requestData.status && requestData.status !== 'pending') 
        ? (requestData.reviewedAt || new Date()) 
        : existing.reviewedAt,
    };
    this.financialInstitutionRequests.set(id, updated);
    return updated;
  }

  /**
   * Migrates existing legacy products to the new 3-layer architecture
   * Converts Products → ProductTemplates → InstitutionProducts
   */
  public migrateExistingData() {
    // El backfill legacy debe ejecutarse una sola vez y distinguir de forma inequívoca productos preexistentes de ofertas nuevas.
    // Nunca convertir un borrador nuevo en publicado al reiniciar.
    if (this.legacyBackfilled) {
      return;
    }
    this.legacyBackfilled = true;

    console.log("🔄 Starting migration of legacy products to 3-layer architecture...");

    // Convert existing Products to ProductTemplates
    const legacyProducts = Array.from(this.products.values());
    
    legacyProducts.forEach(legacyProduct => {
      // Create generic ProductTemplate from legacy Product
      const template: ProductTemplate = {
        id: `template-${legacyProduct.id}`,
        name: legacyProduct.name,
        description: legacyProduct.description,
        category: legacyProduct.category,
        availableVariables: legacyProduct.availableVariables || {},
        baseConfiguration: legacyProduct.configuration || {},
        isActive: legacyProduct.isActive,
        createdBy: "user-super-admin", // System migration
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      this.productTemplates.set(template.id, template);
      console.log(`✅ Created ProductTemplate: ${template.name}`);

      // Create InstitutionProduct linking template to its institution
      if (legacyProduct.institutionId) {
        const institutionProduct: InstitutionProduct = {
          id: `inst-prod-${legacyProduct.id}`,
          templateId: template.id,
          institutionId: legacyProduct.institutionId,
          name: legacyProduct.name,
          customName: legacyProduct.name, // Use same name initially
          productType: legacyProduct.category || "credito_simple",
          configuration: legacyProduct.configuration || {},
          activeVariables: legacyProduct.availableVariables || {},
          status: legacyProduct.isActive ? "published" : "archived",
          currentVersionNumber: 1,
          isActive: legacyProduct.isActive,
          createdBy: "user-super-admin", // System migration
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        this.institutionProducts.set(institutionProduct.id, institutionProduct);

        // Generar versión inicial 1 publicada para productos legacy activos
        if (legacyProduct.isActive) {
          const v1: InstitutionProductVersion = {
            id: `ipv-legacy-${legacyProduct.id}`,
            institutionProductId: institutionProduct.id,
            versionNumber: 1,
            status: "published",
            effectiveFrom: new Date(),
            effectiveTo: null,
            conditions: legacyProduct.configuration || {},
            requirements: { targetProfiles: [] },
            requiredDocuments: [],
            variablesConfiguration: legacyProduct.availableVariables || {},
            changeReason: "Migración de producto legacy activo a versión publicada 1",
            versionHash: computeInstitutionProductVersionHash({
              institutionProductId: institutionProduct.id,
              versionNumber: 1,
              conditions: legacyProduct.configuration || {},
              requirements: { targetProfiles: [] },
              requiredDocuments: [],
              variablesConfiguration: legacyProduct.availableVariables || {},
            }),
            publishedAt: new Date(),
            publishedBy: "user-super-admin",
            createdBy: "user-super-admin",
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          this.institutionProductVersions.set(v1.id, v1);
        } else {
          // Generar versión inicial 1 archivada para productos legacy inactivos
          const v1: InstitutionProductVersion = {
            id: `ipv-legacy-${legacyProduct.id}`,
            institutionProductId: institutionProduct.id,
            versionNumber: 1,
            status: "archived",
            effectiveFrom: legacyProduct.createdAt || new Date(),
            effectiveTo: new Date(),
            conditions: legacyProduct.configuration || {},
            requirements: { targetProfiles: [] },
            requiredDocuments: [],
            variablesConfiguration: legacyProduct.availableVariables || {},
            changeReason: "Migración de producto legacy inactivo a versión archivada 1",
            versionHash: computeInstitutionProductVersionHash({
              institutionProductId: institutionProduct.id,
              versionNumber: 1,
              conditions: legacyProduct.configuration || {},
              requirements: { targetProfiles: [] },
              requiredDocuments: [],
              variablesConfiguration: legacyProduct.availableVariables || {},
            }),
            publishedAt: null,
            publishedBy: null,
            createdBy: "user-super-admin",
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          this.institutionProductVersions.set(v1.id, v1);
        }

        console.log(`✅ Created InstitutionProduct: ${institutionProduct.customName} for institution ${legacyProduct.institutionId} (status: ${institutionProduct.status})`);
      }
    });

    console.log(`🎉 Migration completed! Created ${this.productTemplates.size} templates and ${this.institutionProducts.size} institution products`);
  }

  // Credit Submission Requests operations
  async getCreditSubmissionRequests(filters?: { status?: string; brokerId?: string; brokerIds?: string[]; clientId?: string; tenantId?: string; tenantIds?: string[] }): Promise<CreditSubmissionRequest[]> {
    let requests = Array.from(this.creditSubmissionRequests.values());
    
    if (filters?.tenantIds && filters.tenantIds.length > 0) {
      requests = requests.filter(r => r.tenantId && filters.tenantIds!.includes(r.tenantId));
    } else if (filters?.tenantId) {
      requests = requests.filter(r => r.tenantId === filters.tenantId);
    }

    if (filters?.status) {
      requests = requests.filter(r => r.status === filters.status);
    }
    
    if (filters?.brokerIds && filters.brokerIds.length > 0) {
      requests = requests.filter(r => filters.brokerIds!.includes(r.brokerId));
    } else if (filters?.brokerId) {
      requests = requests.filter(r => r.brokerId === filters.brokerId);
    }

    if (filters?.clientId) {
      requests = requests.filter(r => r.clientId === filters.clientId);
    }
    
    return requests.sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTime - aTime; // Most recent first
    });
  }

  async getCreditSubmissionRequest(id: string): Promise<CreditSubmissionRequest | undefined> {
    return this.creditSubmissionRequests.get(id);
  }

  async createCreditSubmissionRequest(requestData: InsertCreditSubmissionRequest): Promise<CreditSubmissionRequest> {
    const explicitOfferId = (requestData as any).institutionProductId || (requestData as any).offerId;
    if (explicitOfferId) {
      const product = this.institutionProducts.get(explicitOfferId);
      if (!product) {
        throw new Error("La oferta especificada no existe.");
      }
      const versions = Array.from(this.institutionProductVersions.values()).filter(
        v => v.institutionProductId === explicitOfferId
      );
      if (!isOfferEligibleForRequests(product, versions)) {
        throw new Error("La oferta seleccionada se encuentra en borrador o no cuenta con una versión publicada vigente.");
      }
    }

    const id = randomUUID();
    const brokerAtOrigination = this.users.get(requestData.brokerId);
    let originMasterBrokerId: string | null = null;
    if (brokerAtOrigination?.role === "master_broker") {
      originMasterBrokerId = brokerAtOrigination.id;
    } else if (brokerAtOrigination?.role === "broker" && brokerAtOrigination.masterBrokerId) {
      const parentAtOrigination = this.users.get(brokerAtOrigination.masterBrokerId);
      originMasterBrokerId =
        parentAtOrigination?.role === "master_broker" ? parentAtOrigination.id : null;
    }

    const request: CreditSubmissionRequest = {
      ...requestData,
      id,
      tenantId: requestData.tenantId ?? null,
      originMasterBrokerId,
      createdBy: requestData.createdBy ?? null,
      purpose: requestData.purpose ?? null,
      brokerNotes: requestData.brokerNotes ?? null,
      mortgageData: requestData.mortgageData ?? {},
      status: requestData.status ?? "pending_admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.creditSubmissionRequests.set(id, request);
    return request;
  }

  async updateCreditSubmissionRequest(id: string, requestData: Partial<InsertCreditSubmissionRequest>): Promise<CreditSubmissionRequest | undefined> {
    const existing = this.creditSubmissionRequests.get(id);
    if (!existing) return undefined;

    const { originMasterBrokerId: _immutableOrigin, ...safeRequestData } = requestData as any;
    const updated: CreditSubmissionRequest = {
      ...existing,
      ...safeRequestData,
      updatedAt: new Date(),
    };
    this.creditSubmissionRequests.set(id, updated);
    return updated;
  }

  // Credit Submission Targets operations
  async getCreditSubmissionTargets(filters?: { requestId?: string; status?: string; financialInstitutionId?: string }): Promise<CreditSubmissionTarget[]> {
    let targets = Array.from(this.creditSubmissionTargets.values());
    
    if (filters?.requestId) {
      targets = targets.filter(t => t.requestId === filters.requestId);
    }
    
    if (filters?.status) {
      targets = targets.filter(t => t.status === filters.status);
    }
    
    if (filters?.financialInstitutionId) {
      targets = targets.filter(t => t.financialInstitutionId === filters.financialInstitutionId);
    }
    
    return targets;
  }

  async getCreditSubmissionTarget(id: string): Promise<CreditSubmissionTarget | undefined> {
    return this.creditSubmissionTargets.get(id);
  }

  async getCreditSubmissionTargetByCreditId(creditId: string): Promise<CreditSubmissionTarget | undefined> {
    return Array.from(this.creditSubmissionTargets.values()).find(target => target.creditId === creditId);
  }

  async getCreditSubmissionTargetsByRequest(requestId: string): Promise<CreditSubmissionTarget[]> {
    return Array.from(this.creditSubmissionTargets.values()).filter(target => target.requestId === requestId);
  }

  async createCreditSubmissionTarget(targetData: InsertCreditSubmissionTarget): Promise<CreditSubmissionTarget> {
    const id = randomUUID();
    const target: CreditSubmissionTarget = {
      ...targetData,
      id,
      status: targetData.status ?? "pending_admin",
      // Match PostgreSQL default for targets that have not been selected.
      isWinner: targetData.isWinner === undefined ? false : targetData.isWinner,
      creditId: targetData.creditId ?? null,
      reviewedBy: targetData.reviewedBy ?? null,
      adminNotes: targetData.adminNotes ?? null,
      reviewedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.creditSubmissionTargets.set(id, target);
    return target;
  }

  async updateCreditSubmissionTarget(id: string, targetData: Partial<InsertCreditSubmissionTarget>, externalReview?: ExternalProposalReview): Promise<CreditSubmissionTarget | undefined> {
    const existing = this.creditSubmissionTargets.get(id);
    if (!existing) return undefined;
    let externalAdminNotes: string | undefined;
    if (externalReview) {
      if (targetData.status !== "institution_approved" || !targetData.institutionProposal || targetData.proposalDocument !== undefined) {
        throw new Error("EXTERNAL_PROPOSAL_INVALID_TRANSITION");
      }
      const parent = await this.getCreditSubmissionRequest(existing.requestId);
      externalAdminNotes = externalProposalReviewNote(existing, parent?.status, externalReview);
    }
    if (externalReview || targetData.institutionProposal !== undefined ||
        targetData.proposalDocument !== undefined ||
        ["institution_approved", "institution_rejected", "approved", "rejected",
          "returned_to_broker", "sent"].includes(targetData.status || "")) {
      assertTargetReviewMutable(existing);
      if (!externalReview && (targetData.institutionProposal !== undefined ||
           targetData.proposalDocument !== undefined ||
           targetData.status === "institution_approved") &&
          !["contact_initiated", "sent", "institution_approved"].includes(existing.status)) {
        throw new Error("PROPOSAL_REQUIRES_COMMERCIAL_CONTACT");
      }
    }

    const updated: CreditSubmissionTarget = {
      ...existing,
      ...targetData,
      ...(externalAdminNotes !== undefined ? {adminNotes:externalAdminNotes} : {}),
      updatedAt: new Date(),
    };
    this.creditSubmissionTargets.set(id, updated);
    return updated;
  }

  async approveCreditSubmissionTarget(targetId: string, adminId: string, adminNotes?: string, details?: string): Promise<CreditSubmissionTarget | undefined> {
    const existing = this.creditSubmissionTargets.get(targetId);
    if (!existing) return undefined;
    assertTargetReviewMutable(existing);

    const updated: CreditSubmissionTarget = {
      ...existing,
      status: "approved",
      reviewedBy: adminId,
      adminNotes: adminNotes || null,
      details: details || null,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    };
    this.creditSubmissionTargets.set(targetId, updated);
    return updated;
  }

  async rejectCreditSubmissionTarget(targetId: string, adminId: string, adminNotes?: string): Promise<CreditSubmissionTarget | undefined> {
    const existing = this.creditSubmissionTargets.get(targetId);
    if (!existing) return undefined;
    assertTargetReviewMutable(existing);

    const updated: CreditSubmissionTarget = {
      ...existing,
      status: "rejected",
      reviewedBy: adminId,
      adminNotes: adminNotes || null,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    };
    this.creditSubmissionTargets.set(targetId, updated);
    return updated;
  }

  async returnCreditSubmissionTargetToBroker(targetId: string, adminId: string, details?: string, adminNotes?: string): Promise<CreditSubmissionTarget | undefined> {
    const existing = this.creditSubmissionTargets.get(targetId);
    if (!existing) return undefined;
    assertTargetReviewMutable(existing);

    const updated: CreditSubmissionTarget = {
      ...existing,
      status: "returned_to_broker",
      reviewedBy: adminId,
      adminNotes: adminNotes || null,
      details: details || null, // Comments for broker
      reviewedAt: new Date(),
      updatedAt: new Date(),
    };
    this.creditSubmissionTargets.set(targetId, updated);
    return updated;
  }

  // Bloque 11: Real Transactional Mortgage Lead creation in MemStorage
  async createMortgageLeadTransactional(params: {
    clientData?: InsertClient;
    clientId?: string;
    submissionData: Omit<InsertCreditSubmissionRequest, 'clientId'>;
    financialInstitutionIds?: string[];
  }): Promise<{
    client: Client;
    submission: CreditSubmissionRequest;
    targets: CreditSubmissionTarget[];
  }> {
    const clientsBackup = new Map(this.clients);
    const submissionsBackup = new Map(this.creditSubmissionRequests);
    const targetsBackup = new Map(this.creditSubmissionTargets);

    try {
      let client: Client;
      if (params.clientData) {
        client = await this.createClient(params.clientData);
      } else if (params.clientId) {
        const existing = await this.getClient(params.clientId);
        if (!existing) {
          throw new Error("Cliente no encontrado");
        }
        client = existing;
      } else {
        throw new Error("Se requiere clientData (Camino A) o clientId (Camino B)");
      }

      const submission = await this.createCreditSubmissionRequest({
        ...params.submissionData,
        clientId: client.id,
      } as InsertCreditSubmissionRequest);

      const targets: CreditSubmissionTarget[] = [];
      if (Array.isArray(params.financialInstitutionIds) && params.financialInstitutionIds.length > 0) {
        for (const institutionId of params.financialInstitutionIds) {
          const target = await this.createCreditSubmissionTarget({
            requestId: submission.id,
            financialInstitutionId: institutionId,
            status: 'pending_admin',
          });
          targets.push(target);
        }
      }

      return { client, submission, targets };
    } catch (error) {
      this.clients = clientsBackup;
      this.creditSubmissionRequests = submissionsBackup;
      this.creditSubmissionTargets = targetsBackup;
      throw error;
    }
  }

  // Promo codes & redemptions operations (Bloque 10)
  async getPromoCodes(filters?: { isActive?: boolean; targetScope?: string }): Promise<PromoCode[]> {
    let list = Array.from(this.promoCodes.values());
    if (filters) {
      if (filters.isActive !== undefined) {
        list = list.filter(p => p.isActive === filters.isActive);
      }
      if (filters.targetScope) {
        list = list.filter(p => p.targetScope === filters.targetScope);
      }
    }
    return list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }

  async getPromoCode(id: string): Promise<PromoCode | undefined> {
    return this.promoCodes.get(id);
  }

  async getPromoCodeByCode(code: string): Promise<PromoCode | undefined> {
    const clean = code.trim().toUpperCase();
    return Array.from(this.promoCodes.values()).find(p => p.code.toUpperCase() === clean);
  }

  async createPromoCode(data: InsertPromoCode & { createdBy?: string }): Promise<PromoCode> {
    const id = (data as any).id || randomUUID();
    const cleanCode = data.code.trim().toUpperCase();
    const promo: PromoCode = {
      id,
      code: cleanCode,
      name: data.name,
      description: data.description || null,
      benefitType: data.benefitType,
      benefitValue: String(data.benefitValue || "0.00"),
      durationMonths: data.durationMonths !== undefined ? data.durationMonths : null,
      startsAt: data.startsAt ? new Date(data.startsAt) : new Date(),
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      isActive: data.isActive !== undefined ? data.isActive : true,
      maxUses: data.maxUses !== undefined ? data.maxUses : null,
      currentUses: 0,
      targetScope: data.targetScope || "global",
      targetEntityId: data.targetEntityId || null,
      createdBy: data.createdBy || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.promoCodes.set(id, promo);
    return promo;
  }

  async updatePromoCode(id: string, data: Partial<InsertPromoCode> & { currentUses?: number; isActive?: boolean }): Promise<PromoCode | undefined> {
    const existing = this.promoCodes.get(id);
    if (!existing) return undefined;
    const updated: PromoCode = {
      ...existing,
      ...data,
      code: data.code ? data.code.trim().toUpperCase() : existing.code,
      benefitValue: data.benefitValue !== undefined ? String(data.benefitValue) : existing.benefitValue,
      updatedAt: new Date(),
    };
    this.promoCodes.set(id, updated);
    return updated;
  }

  async getPromoRedemptions(filters?: { promoCodeId?: string; userId?: string; tenantId?: string }): Promise<PromoRedemption[]> {
    let list = Array.from(this.promoRedemptions.values());
    if (filters) {
      if (filters.promoCodeId) list = list.filter(r => r.promoCodeId === filters.promoCodeId);
      if (filters.userId) list = list.filter(r => r.userId === filters.userId);
      if (filters.tenantId) list = list.filter(r => r.tenantId === filters.tenantId);
    }
    return list.sort((a, b) => new Date(b.appliedAt || 0).getTime() - new Date(a.appliedAt || 0).getTime());
  }

  async getPromoRedemption(id: string): Promise<PromoRedemption | undefined> {
    return this.promoRedemptions.get(id);
  }

  async createPromoRedemption(data: InsertPromoRedemption): Promise<PromoRedemption> {
    const id = (data as any).id || randomUUID();
    const redemption: PromoRedemption = {
      id,
      promoCodeId: data.promoCodeId,
      userId: data.userId,
      tenantId: data.tenantId || null,
      appliedAt: new Date(),
      startsAt: data.startsAt ? new Date(data.startsAt) : new Date(),
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      status: data.status || "active",
      metadata: data.metadata || {},
      createdAt: new Date(),
    };
    this.promoRedemptions.set(id, redemption);
    
    // Increment promo currentUses
    const promo = this.promoCodes.get(data.promoCodeId);
    if (promo) {
      promo.currentUses = (promo.currentUses || 0) + 1;
      promo.updatedAt = new Date();
      this.promoCodes.set(promo.id, promo);
    }

    return redemption;
  }

  async getUserActiveRedemption(userId: string): Promise<{ redemption: PromoRedemption; promoCode: PromoCode } | undefined> {
    const userRedemptions = Array.from(this.promoRedemptions.values())
      .filter(r => r.userId === userId && r.status === "active")
      .sort((a, b) => new Date(b.appliedAt || 0).getTime() - new Date(a.appliedAt || 0).getTime());
    
    if (userRedemptions.length === 0) return undefined;
    const redemption = userRedemptions[0];
    const promoCode = this.promoCodes.get(redemption.promoCodeId);
    if (!promoCode) return undefined;
    return { redemption, promoCode };
  }

  async updateUserAccessStatus(userId: string, accessStatus: string, expiresAt?: Date | null, notes?: string | null, activePromoId?: string | null): Promise<User | undefined> {
    const user = this.users.get(userId);
    if (!user) return undefined;
    const updated: User = {
      ...user,
      accessStatus,
      accessStatusExpiresAt: expiresAt !== undefined ? expiresAt : user.accessStatusExpiresAt,
      accessStatusNotes: notes !== undefined ? notes : user.accessStatusNotes,
      activePromoId: activePromoId !== undefined ? activePromoId : user.activePromoId,
      updatedAt: new Date(),
    };
    this.users.set(userId, updated);
    return updated;
  }

  async updateTenantAccessStatus(tenantId: string, accessStatus: string, expiresAt?: Date | null): Promise<Tenant | undefined> {
    const tenant = this.tenants.get(tenantId);
    if (!tenant) return undefined;
    const updated: Tenant = {
      ...tenant,
      accessStatus,
      accessStatusExpiresAt: expiresAt !== undefined ? expiresAt : tenant.accessStatusExpiresAt,
      updatedAt: new Date(),
    };
    this.tenants.set(tenantId, updated);
    return updated;
  }

  // Configuration Tabs operations

}

// Import DbStorage (ready for future use)
import { DbStorage } from "./dbStorage";

// Keep MemStorage available for fallback/testing if needed
export const memStorage = new MemStorage();

// Use memory storage for local preview when requested, otherwise keep PostgreSQL storage.
export const storage = process.env.USE_MEMORY_STORAGE === "true" || process.env.NODE_ENV === "test" ? memStorage : new DbStorage();

// DbStorage remains the primary storage system for normal environments.
