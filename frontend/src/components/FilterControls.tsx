// @ts-nocheck
import {
  Box,
  Button,
  CloseButton,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogPositioner,
  DialogRoot,
  DialogTitle,
  FieldLabel,
  FieldRoot,
  Grid,
  IconButton,
  Input,
  NativeSelect,
  Portal,
} from '@chakra-ui/react'
import {
  defaultCity,
  normalizeAgeRatingFilter,
  normalizeImdbRatingFilter,
  normalizeLanguageFilter,
} from '../utils/cinema'

function ClearIcon() {
  return (
    <Box
      aria-hidden="true"
      as="svg"
      boxSize="4"
      color="currentColor"
      fill="none"
      viewBox="0 0 20 20"
    >
      <path
        d="M5 5l10 10M15 5L5 15"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
    </Box>
  )
}

function FilterSelect({
  fieldProps,
  indicatorInsetEnd = '4',
  label,
  labelProps,
  fieldPr = '12',
  value,
  onChange,
  children,
  ...props
}) {
  return (
    <FieldRoot gap="1.5" w="100%" {...props}>
      <FieldLabel
        color="gray.600"
        fontSize="xs"
        fontWeight="800"
        textTransform="uppercase"
        {...labelProps}
      >
        {label}
      </FieldLabel>
      <NativeSelect.Root w="100%">
        <NativeSelect.Field
          bg="white"
          borderColor="gray.300"
          borderRadius="12px"
          color="gray.900"
          minH="44px"
          onChange={onChange}
          pr={fieldPr}
          value={value}
          {...fieldProps}
        >
          {children}
        </NativeSelect.Field>
        <NativeSelect.Indicator insetEnd={indicatorInsetEnd} />
      </NativeSelect.Root>
    </FieldRoot>
  )
}

function FilterChip({ children, onClear }) {
  return (
    <Button
      bg="white"
      borderColor="gray.300"
      borderRadius="full"
      borderWidth="1px"
      color="gray.800"
      fontSize="xs"
      fontWeight="700"
      h="30px"
      minW="0"
      onClick={onClear}
      px="2.5"
      variant="ghost"
      _hover={{ bg: '#e7f6f1' }}
    >
      {children}
      <Box as="span" color="gray.500" ml="1.5">
        x
      </Box>
    </Button>
  )
}

export function FilterControls({
  ageRating,
  ageRatings,
  cinema,
  cinemas,
  cities,
  city,
  clearFilters,
  hasActiveFilters,
  imdbRating,
  isFetching,
  isFilterDialogOpen,
  language,
  languages,
  search,
  searchInputRef,
  selectedDate,
  setAgeRating,
  setCinema,
  setCity,
  setImdbRating,
  setIsFilterDialogOpen,
  setLanguage,
  setSearch,
  setSelectedDate,
}) {
  const activeFilterChips = [
    selectedDate === 'tomorrow' && {
      label: 'Homme',
      onClear: () => setSelectedDate('today'),
    },
    search.trim() && {
      label: search.trim(),
      onClear: () => setSearch(''),
    },
    city !== defaultCity && {
      label: city === 'all' ? 'Kõik linnad' : city,
      onClear: () => {
        setCity(defaultCity)
        setCinema('all')
      },
    },
    cinema !== 'all' && {
      label: cinema,
      onClear: () => setCinema('all'),
    },
    language !== 'all' && {
      label: language,
      onClear: () => setLanguage('all'),
    },
    ageRating !== 'all' && {
      label: ageRating,
      onClear: () => setAgeRating('all'),
    },
    imdbRating !== 'all' && {
      label: `IMDb ${imdbRating}+`,
      onClear: () => setImdbRating('all'),
    },
  ].filter(Boolean)

  return (
    <>
      <Grid
        aria-label="Kava filtrid"
        as="section"
        gap="3"
        mb="4"
        templateColumns={{
          base: 'minmax(0, 1fr) 96px',
          md: 'minmax(120px, 1fr) minmax(120px, 1fr) minmax(105px, 1fr) minmax(105px, 1fr) 74px 44px',
          lg: 'minmax(130px, 0.8fr) minmax(190px, 1fr) minmax(260px, 2fr) repeat(3, minmax(115px, 1fr)) 78px 44px',
        }}
      >
        <Grid
          gap="3"
          gridColumn={{ base: '1 / -1', md: '1 / span 2', lg: '1 / span 2' }}
          templateColumns={{
            base: 'minmax(105px, 0.8fr) minmax(0, 1.2fr)',
            md: 'minmax(130px, 0.8fr) minmax(190px, 1fr)',
            lg: 'minmax(130px, 0.8fr) minmax(190px, 1fr)',
          }}
        >
          <FilterSelect
            fieldProps={{
              bg: '#dffcf2',
              borderColor: '#0f9f6e',
              borderWidth: '2px',
              color: '#064e3b',
              fontWeight: '900',
            }}
            label="Linn"
            labelProps={{ color: '#087553' }}
            onChange={(event) => {
              setCity(event.target.value)
              setCinema('all')
            }}
            value={city}
          >
            <option value="all">Kõik</option>
            {cities.map((cityName) => (
              <option key={cityName} value={cityName}>
                {cityName}
              </option>
            ))}
          </FilterSelect>

          <FieldRoot gap="1.5" w="100%">
            <FieldLabel color="gray.600" fontSize="xs" fontWeight="800" textTransform="uppercase">
              Päev
            </FieldLabel>
            <Box display="grid" gap="2" gridTemplateColumns="1fr 1fr" minH="44px" w="100%">
              {[
                ['today', 'Täna'],
                ['tomorrow', 'Homme'],
              ].map(([value, label]) => (
                <Button
                  bg={selectedDate === value ? '#0f9f6e' : 'transparent'}
                  borderColor={selectedDate === value ? '#0f9f6e' : 'gray.300'}
                  borderRadius="12px"
                  borderWidth="1px"
                  color={selectedDate === value ? 'white' : 'gray.700'}
                  disabled={isFetching}
                  fontWeight="800"
                  h="44px"
                  key={value}
                  minW="0"
                  onClick={() => setSelectedDate(value)}
                  px="2"
                  variant="ghost"
                  _hover={{ bg: selectedDate === value ? '#087553' : '#e7f6f1' }}
                >
                  {label}
                </Button>
              ))}
            </Box>
          </FieldRoot>
        </Grid>

        <FieldRoot gap="1.5" gridColumn={{ md: '3 / span 4', lg: 'auto' }} w="100%">
          <FieldLabel color="gray.600" fontSize="xs" fontWeight="800" textTransform="uppercase">
            Otsing
          </FieldLabel>
          <Box position="relative" w="100%">
            <Input
              bg="white"
              borderColor="gray.300"
              borderRadius="12px"
              minH="44px"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filmi pealkiri"
              pr="11"
              ref={searchInputRef}
              value={search}
              w="100%"
            />
            {search && (
              <IconButton
                aria-label="Tühjenda otsing"
                bg="transparent"
                color="gray.500"
                h="30px"
                minW="30px"
                onClick={() => setSearch('')}
                position="absolute"
                right="7px"
                top="50%"
                transform="translateY(-50%)"
                variant="ghost"
                w="30px"
                _hover={{ bg: '#e7f6f1', color: 'gray.900' }}
              >
                <ClearIcon />
              </IconButton>
            )}
          </Box>
        </FieldRoot>

        <Box alignSelf="end" display={{ base: 'flex', md: 'none' }}>
          <Button
            bg="white"
            borderColor="gray.300"
            borderRadius="12px"
            borderWidth="1px"
            color="gray.900"
            fontWeight="800"
            h="44px"
            onClick={() => setIsFilterDialogOpen(true)}
            variant="ghost"
            w="100%"
            _hover={{ bg: '#e7f6f1' }}
          >
            Filtrid
          </Button>
        </Box>

        <FilterSelect
          display={{ base: 'none', md: 'grid' }}
          gridColumn={{ md: '1 / span 2', lg: 'auto' }}
          label="Kino"
          onChange={(event) => setCinema(event.target.value)}
          value={cinema}
        >
          <option value="all">Kõik</option>
          {cinemas.map((cinemaName) => (
            <option key={cinemaName} value={cinemaName}>
              {cinemaName}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          display={{ base: 'none', md: 'grid' }}
          gridColumn={{ md: '3', lg: 'auto' }}
          label="Keel"
          onChange={(event) => setLanguage(normalizeLanguageFilter(event.target.value))}
          value={language}
        >
          <option value="all">Kõik</option>
          {languages.map((languageName) => (
            <option key={languageName} value={languageName}>
              {languageName}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          display={{ base: 'none', md: 'grid' }}
          gridColumn={{ md: '4', lg: 'auto' }}
          label="Vanusepiirang"
          onChange={(event) => setAgeRating(normalizeAgeRatingFilter(event.target.value))}
          value={ageRating}
        >
          <option value="all">Kõik</option>
          {ageRatings.map((rating) => (
            <option key={rating} value={rating}>
              {rating}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          display={{ base: 'none', md: 'grid' }}
          fieldPr="8"
          gridColumn={{ md: '5', lg: 'auto' }}
          indicatorInsetEnd="2.5"
          label="IMDb"
          onChange={(event) => setImdbRating(normalizeImdbRatingFilter(event.target.value))}
          value={imdbRating}
        >
          <option value="all">Kõik</option>
          {['9', '8', '7', '6', '5'].map((rating) => (
            <option key={rating} value={rating}>
              {rating}+
            </option>
          ))}
        </FilterSelect>

        <Box
          alignSelf="end"
          display={{ base: 'none', md: 'flex' }}
          gridColumn={{ md: '6', lg: 'auto' }}
          justifyContent="flex-end"
        >
          <IconButton
            aria-label="Tühjenda kõik filtrid"
            bg="#dffcf2"
            borderColor="#0d9488"
            borderRadius="12px"
            borderWidth="2px"
            color="#064e3b"
            disabled={!hasActiveFilters}
            h="44px"
            minW="44px"
            onClick={clearFilters}
            variant="ghost"
            w="44px"
            _hover={{ bg: '#0d9488', color: 'white' }}
          >
            <ClearIcon />
          </IconButton>
        </Box>

      </Grid>

      {activeFilterChips.length > 0 && (
        <Box display={{ base: 'flex', md: 'none' }} flexWrap="wrap" gap="2" mb="4">
          {activeFilterChips.map((chip) => (
            <FilterChip key={chip.label} onClear={chip.onClear}>
              {chip.label}
            </FilterChip>
          ))}
          <FilterChip onClear={clearFilters}>Kõik</FilterChip>
        </Box>
      )}

      <DialogRoot
        lazyMount
        onOpenChange={(details) => setIsFilterDialogOpen(details.open)}
        open={isFilterDialogOpen}
      >
        <Portal>
          <DialogBackdrop bg="blackAlpha.500" />
          <DialogPositioner
            alignItems="flex-end"
            display={{ base: 'flex', md: 'none' }}
            justifyContent="center"
            p="0"
          >
            <DialogContent bg="#f5fbf8" borderTopRadius="16px" maxW="100vw" p="4" w="100vw">
              <Box alignItems="center" display="flex" justifyContent="space-between" mb="4">
                <DialogTitle fontSize="lg" fontWeight="800">
                  Filtrid
                </DialogTitle>
                <DialogCloseTrigger asChild>
                  <CloseButton aria-label="Sulge filtrid" />
                </DialogCloseTrigger>
              </Box>
              <Box display="grid" gap="4">
                <Grid gap="3" templateColumns="1fr 1fr">
                  <FilterSelect
                    fieldProps={{
                      bg: '#dffcf2',
                      borderColor: '#0f9f6e',
                      borderWidth: '2px',
                      color: '#064e3b',
                      fontWeight: '900',
                    }}
                    label="Linn"
                    labelProps={{ color: '#087553' }}
                    onChange={(event) => {
                      setCity(event.target.value)
                      setCinema('all')
                    }}
                    value={city}
                  >
                    <option value="all">Kõik</option>
                    {cities.map((cityName) => (
                      <option key={cityName} value={cityName}>
                        {cityName}
                      </option>
                    ))}
                  </FilterSelect>

                  <FilterSelect
                    label="Kino"
                    onChange={(event) => setCinema(event.target.value)}
                    value={cinema}
                  >
                    <option value="all">Kõik</option>
                    {cinemas.map((cinemaName) => (
                      <option key={cinemaName} value={cinemaName}>
                        {cinemaName}
                      </option>
                    ))}
                  </FilterSelect>
                </Grid>

                <Grid gap="3" templateColumns="1fr 1fr 74px">
                  <FilterSelect
                    label="Keel"
                    onChange={(event) => setLanguage(normalizeLanguageFilter(event.target.value))}
                    value={language}
                  >
                    <option value="all">Kõik</option>
                    {languages.map((languageName) => (
                      <option key={languageName} value={languageName}>
                        {languageName}
                      </option>
                    ))}
                  </FilterSelect>

                  <FilterSelect
                    label="Vanusepiirang"
                    onChange={(event) => setAgeRating(normalizeAgeRatingFilter(event.target.value))}
                    value={ageRating}
                  >
                    <option value="all">Kõik</option>
                    {ageRatings.map((rating) => (
                      <option key={rating} value={rating}>
                        {rating}
                      </option>
                    ))}
                  </FilterSelect>

                  <FilterSelect
                    fieldPr="8"
                    indicatorInsetEnd="2.5"
                    label="IMDb"
                    onChange={(event) => setImdbRating(normalizeImdbRatingFilter(event.target.value))}
                    value={imdbRating}
                  >
                    <option value="all">Kõik</option>
                    {['9', '8', '7', '6', '5'].map((rating) => (
                      <option key={rating} value={rating}>
                        {rating}+
                      </option>
                    ))}
                  </FilterSelect>
                </Grid>

                <Box display="grid" gap="2" gridTemplateColumns="1fr 1fr" mt="3">
                  <Button
                    bg="white"
                    borderColor="gray.300"
                    borderRadius="12px"
                    borderWidth="1px"
                    disabled={!hasActiveFilters}
                    onClick={clearFilters}
                    variant="ghost"
                  >
                    Tühjenda
                  </Button>
                  <Button
                    bg="#0f9f6e"
                    borderRadius="12px"
                    color="white"
                    fontWeight="800"
                    onClick={() => setIsFilterDialogOpen(false)}
                    _hover={{ bg: '#087553' }}
                  >
                    Valmis
                  </Button>
                </Box>
              </Box>
            </DialogContent>
          </DialogPositioner>
        </Portal>
      </DialogRoot>
    </>
  )
}
