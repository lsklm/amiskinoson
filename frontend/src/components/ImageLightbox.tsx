// @ts-nocheck
import {
  Box,
  CloseButton,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogPositioner,
  DialogRoot,
  DialogTitle,
  Image,
  Portal,
  Text,
} from '@chakra-ui/react'

export function ImageLightbox({ image, onClose }) {
  return (
    <DialogRoot
      lazyMount
      onOpenChange={(details) => {
        if (!details.open) {
          onClose()
        }
      }}
      open={Boolean(image)}
    >
      <Portal>
        <DialogBackdrop bg="blackAlpha.800" />
        <DialogPositioner
          alignItems="center"
          display="flex"
          justifyContent="center"
          p="0"
        >
          <DialogContent
            bg="black"
            borderRadius={{ base: 0, md: 'lg' }}
            display="inline-block"
            maxH={{ base: '100svh', md: '94vh', lg: '90vh' }}
            maxW={{ base: '100vw', md: '94vw', lg: '96vw' }}
            overflow="hidden"
            p="0"
            w="auto"
          >
            <Box
              alignItems="flex-start"
              bg="linear-gradient(rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0))"
              color="white"
              display="flex"
              gap="4"
              justifyContent="space-between"
              left="0"
              p="4"
              pb="10"
              position="absolute"
              right="0"
              top="0"
              zIndex="1"
            >
              <Box minW="0">
                <DialogTitle fontSize="lg" fontWeight="800">
                  {image?.title}
                </DialogTitle>
                {image?.originalTitle && (
                  <Text color="whiteAlpha.800" fontSize="sm" mt="1">
                    {image.originalTitle}
                  </Text>
                )}
              </Box>
              <DialogCloseTrigger asChild>
                <CloseButton
                  aria-label="Sulge pilt"
                  color="white"
                  flex="0 0 auto"
                  _hover={{ bg: 'whiteAlpha.300' }}
                />
              </DialogCloseTrigger>
            </Box>
            <Image
              alt=""
              display="block"
              maxH={{ base: '100svh', md: '94vh', lg: '90vh' }}
              maxW={{ base: '100vw', md: '94vw', lg: '96vw' }}
              objectFit="contain"
              src={image?.src}
              w="auto"
            />
          </DialogContent>
        </DialogPositioner>
      </Portal>
    </DialogRoot>
  )
}
